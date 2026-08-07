import 'server-only';

import { and, asc, desc, eq, gt, lt, lte, or } from 'drizzle-orm';

import type { BookingView, CreateBookingBody } from '@/contracts/booking';
import {
  DURATION_MAX_MINUTES,
  DURATION_MIN_MINUTES,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
} from '@/contracts/limits';
import { encodeCursor, type MyBookingsPage, type MyBookingsQuery } from '@/contracts/my-bookings';
import { checkBookingRules, type BookingRuleCode } from '@/domain/booking-rules';
import { nowUtc, OFFICE_TZ, SLOT_MIN } from '@/domain/time';

import { db } from '../db/client';
import { bookings, rooms } from '../db/schema';
import { ApiError } from '../http/errors';
import type { AuthUser } from './auth';
import { assertEmailVerified } from './verification';

/** SQLSTATE of an EXCLUDE constraint violation — the race path of §7, step 7. */
const EXCLUSION_VIOLATION = '23P01';

// curl- and log-facing text, one line per pure invariant. The interface never shows these:
// it maps `code` onto its own dictionary (§8). Numbers come from the shared limits so the
// sentence cannot drift away from the rule it describes.
const RULE_MESSAGES: Record<BookingRuleCode, string> = {
  TITLE_INVALID: `A title is ${TITLE_MIN_LENGTH}–${TITLE_MAX_LENGTH} characters after trimming.`,
  NOT_ALIGNED: `Bookings start and end on a ${SLOT_MIN}-minute boundary of the office clock.`,
  DURATION_INVALID: `A booking lasts ${DURATION_MIN_MINUTES}–${DURATION_MAX_MINUTES} minutes.`,
  OUTSIDE_WORKING_HOURS: `A booking fits inside one office working day in ${OFFICE_TZ}.`,
  IN_THE_PAST: 'A booking starts in the future.',
};

/**
 * Both routes to a taken slot answer identically: the pre-flight SELECT that catches the
 * ordinary case, and the exclusion constraint that catches the race. The client cannot tell
 * them apart, and §7 is explicit that it should not — the outcome is the same slot, gone.
 */
function slotTaken(): ApiError {
  return new ApiError('SLOT_TAKEN', 'That slot is already booked.', {
    startAt: 'overlaps an existing booking',
  });
}

/**
 * True when a database error — or anything it wraps — is the exclusion violation. Drizzle
 * re-throws driver errors inside its own, so the SQLSTATE is read along the cause chain
 * rather than off the top-level error.
 */
function isExclusionViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth += 1) {
    if ((current as { code?: unknown }).code === EXCLUSION_VIOLATION) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Creates one booking, in the order §7 fixes: pure invariants, then the room, then the
 * conflict search on the index, then the INSERT that the exclusion constraint arbitrates.
 *
 * No transaction: the guarantee comes from a single constraint on a single INSERT, so
 * wrapping it would add a lock and change nothing. Two simultaneous requests both pass the
 * pre-flight — neither can see a row the other has not written yet — and the constraint
 * lets exactly one INSERT through.
 */
export async function createBooking(
  actor: AuthUser,
  input: CreateBookingBody,
): Promise<BookingView> {
  // Invariant 11, and first, in the order §7 fixes: who the actor is settles before what
  // they asked for. An unconfirmed account is told that and nothing else, rather than being
  // walked through the form's other complaints on the way to the same refusal.
  assertEmailVerified(actor);

  const [violation] = checkBookingRules(input);
  if (violation !== undefined) {
    throw new ApiError(violation.code, RULE_MESSAGES[violation.code], {
      [violation.field]: RULE_MESSAGES[violation.code],
    });
  }

  const [room] = await db()
    .select({ id: rooms.id })
    .from(rooms)
    .where(eq(rooms.id, input.roomId))
    .limit(1);
  if (room === undefined) {
    throw new ApiError('ROOM_NOT_FOUND', 'The requested room does not exist.');
  }

  // Half-open overlap (§5, invariant 8) expressed as a range query on
  // bookings_room_start_idx: start < theirEnd AND end > theirStart. Never a scan in JS.
  const [clash] = await db()
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.roomId, input.roomId),
        lt(bookings.startAt, input.endAt),
        gt(bookings.endAt, input.startAt),
      ),
    )
    .limit(1);
  if (clash !== undefined) {
    throw slotTaken();
  }

  let created;
  try {
    [created] = await db()
      .insert(bookings)
      .values({
        roomId: input.roomId,
        userId: actor.id,
        title: input.title,
        startAt: input.startAt,
        endAt: input.endAt,
      })
      .returning({
        id: bookings.id,
        roomId: bookings.roomId,
        userId: bookings.userId,
        title: bookings.title,
        startAt: bookings.startAt,
        endAt: bookings.endAt,
      });
  } catch (error) {
    if (isExclusionViolation(error)) {
      throw slotTaken();
    }
    throw error;
  }

  if (created === undefined) {
    throw new ApiError('INTERNAL_ERROR', 'The booking could not be stored.');
  }
  // The author is the actor: no join needed to say a name we were handed.
  return { ...created, authorName: actor.name };
}

/**
 * Cancels one booking. Ownership and existence are settled by the DELETE itself (§8.1): the
 * WHERE clause carries both `id` and `user_id`, so a foreign booking simply matches no row
 * and the two failure cases are told apart only on that miss, with one follow-up SELECT that
 * never runs on the success path.
 */
export async function cancelBooking(actor: AuthUser, bookingId: string): Promise<void> {
  const [deleted] = await db()
    .delete(bookings)
    .where(and(eq(bookings.id, bookingId), eq(bookings.userId, actor.id)))
    .returning({ id: bookings.id });
  if (deleted !== undefined) {
    return;
  }

  const [existing] = await db()
    .select({ id: bookings.id })
    .from(bookings)
    .where(eq(bookings.id, bookingId))
    .limit(1);
  if (existing === undefined) {
    throw new ApiError('BOOKING_NOT_FOUND', 'That booking no longer exists.');
  }
  throw new ApiError('FORBIDDEN', 'Only the booking owner can cancel it.');
}

/**
 * Lists one actor's bookings, keyset-paginated on `(start_at, id)` (§5). "upcoming" reads
 * forward from the cursor in ascending order; "past" reads backward in descending order —
 * the two scopes are mirror images of the same query, never a second code path.
 */
export async function listMyBookings(
  actor: AuthUser,
  query: MyBookingsQuery,
): Promise<MyBookingsPage> {
  const now = nowUtc();
  const upcoming = query.scope === 'upcoming';
  const withinScope = upcoming ? gt(bookings.endAt, now) : lte(bookings.endAt, now);
  const afterCursor =
    query.cursor === undefined
      ? undefined
      : upcoming
        ? or(
            gt(bookings.startAt, query.cursor.startAt),
            and(eq(bookings.startAt, query.cursor.startAt), gt(bookings.id, query.cursor.id)),
          )
        : or(
            lt(bookings.startAt, query.cursor.startAt),
            and(eq(bookings.startAt, query.cursor.startAt), lt(bookings.id, query.cursor.id)),
          );

  const rows = await db()
    .select({
      id: bookings.id,
      roomId: bookings.roomId,
      roomNameEn: rooms.nameEn,
      roomNameUk: rooms.nameUk,
      title: bookings.title,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
    })
    .from(bookings)
    .innerJoin(rooms, eq(bookings.roomId, rooms.id))
    .where(and(eq(bookings.userId, actor.id), withinScope, afterCursor))
    .orderBy(
      upcoming ? asc(bookings.startAt) : desc(bookings.startAt),
      upcoming ? asc(bookings.id) : desc(bookings.id),
    )
    .limit(query.limit + 1);

  const hasMore = rows.length > query.limit;
  const items = hasMore ? rows.slice(0, query.limit) : rows;
  const last = items.at(-1);
  const nextCursor =
    hasMore && last !== undefined ? encodeCursor({ startAt: last.startAt, id: last.id }) : null;

  return { items, nextCursor };
}
