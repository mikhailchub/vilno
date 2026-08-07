import 'server-only';

import { and, asc, desc, eq, gt, inArray, lt, lte, or, sql } from 'drizzle-orm';

import type { BookingView, CancelScope, CreateBookingBody } from '@/contracts/booking';
import {
  DURATION_MAX_MINUTES,
  DURATION_MIN_MINUTES,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
} from '@/contracts/limits';
import { encodeCursor, type MyBookingsPage, type MyBookingsQuery } from '@/contracts/my-bookings';
import { checkBookingRules, type BookingRuleCode } from '@/domain/booking-rules';
import { seriesPositionOf } from '@/domain/series';
import { nowUtc, officeDateOf, OFFICE_TZ, SLOT_MIN } from '@/domain/time';

import { db } from '../db/client';
import { bookings, bookingSeries, rooms } from '../db/schema';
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

/** The same sentence wherever a pure invariant is refused, single booking or series. */
export function ruleMessage(code: BookingRuleCode): string {
  return RULE_MESSAGES[code];
}

/**
 * How many occurrences of the same series come after this one and have not ended yet — the
 * number a `scope=series` cancellation is about, and what its button has to say before the
 * reader presses it. Zero for a booking that is not part of a series, since nothing joins.
 *
 * A correlated count rather than a join: at most one row per booking on screen, served by
 * bookings_series_start_idx, and it keeps the outer query a plain range read.
 */
export const seriesFollowingCount = sql<number>`(
  select count(*)::int from ${bookings} as later
   where later.series_id = ${bookings.seriesId}
     and later.start_at > ${bookings.startAt}
     and later.end_at > now()
)`;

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
export function isExclusionViolation(error: unknown): boolean {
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
    throw new ApiError(violation.code, ruleMessage(violation.code), {
      [violation.field]: ruleMessage(violation.code),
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
        seriesId: bookings.seriesId,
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
 * Where one of the actor's own bookings sits in a series, or null when it sits in none — and
 * also when the booking is not theirs or not there, because both of those are answered by
 * the DELETE below, which is where authorisation stays.
 */
async function ownSeriesPlace(
  actor: AuthUser,
  bookingId: string,
): Promise<{ seriesId: string; startAt: Date } | null> {
  const [row] = await db()
    .select({ seriesId: bookings.seriesId, startAt: bookings.startAt })
    .from(bookings)
    .where(and(eq(bookings.id, bookingId), eq(bookings.userId, actor.id)))
    .limit(1);
  return row === undefined || row.seriesId === null
    ? null
    : { seriesId: row.seriesId, startAt: row.startAt };
}

/**
 * Drops a series once its last occurrence has gone.
 *
 * The cascade only runs the other way — dropping a series takes its bookings with it — so
 * without this a series whose every occurrence was cancelled would sit in the table forever,
 * unreachable by any query the product makes and growing with every cancellation. Two
 * simultaneous cancellations may both reach here; the NOT EXISTS makes the loser a no-op,
 * and no path adds an occurrence to an existing series, so nothing can be orphaned the other
 * way round.
 */
async function dropEmptySeries(ids: readonly string[]): Promise<void> {
  await db()
    .delete(bookingSeries)
    .where(
      and(
        inArray(bookingSeries.id, ids),
        sql`not exists (
          select 1 from ${bookings} where ${bookings.seriesId} = ${bookingSeries.id}
        )`,
      ),
    );
}

/**
 * Cancels one booking, or a booking and the occurrences still ahead of it. Ownership and
 * existence are settled by the DELETE itself (§8.1): the WHERE clause carries both `id` and
 * `user_id`, so a foreign booking simply matches no row and the two failure cases are told
 * apart only on that miss, with one follow-up SELECT that never runs on the success path.
 *
 * `scope=series` widens the WHERE and nothing else. It takes this occurrence and the ones
 * after it — the same set the dialog counted before the reader pressed the button — never an
 * earlier Tuesday the reader is still keeping, and never one that has already ended. Both
 * bounds are inside the statement rather than in a second query, so there is no window in
 * which the set could change under it. Returns how many rows went.
 */
export async function cancelBooking(
  actor: AuthUser,
  bookingId: string,
  scope: CancelScope = 'occurrence',
): Promise<number> {
  // Only the wider scope pays for the extra read, and a booking that turns out to belong to
  // no series falls back to the single-statement path it would have taken anyway.
  const place = scope === 'series' ? await ownSeriesPlace(actor, bookingId) : null;
  const targets =
    place === null
      ? eq(bookings.id, bookingId)
      : or(
          eq(bookings.id, bookingId),
          and(
            eq(bookings.seriesId, place.seriesId),
            gt(bookings.startAt, place.startAt),
            gt(bookings.endAt, nowUtc()),
          ),
        );

  const deleted = await db()
    .delete(bookings)
    .where(and(eq(bookings.userId, actor.id), targets))
    .returning({ id: bookings.id, seriesId: bookings.seriesId });
  if (deleted.length > 0) {
    const emptied = [...new Set(deleted.map((row) => row.seriesId))].filter(
      (id): id is string => id !== null,
    );
    if (emptied.length > 0) await dropEmptySeries(emptied);
    return deleted.length;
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
      seriesId: bookings.seriesId,
      seriesFirstOfficeDate: bookingSeries.firstOfficeDate,
      seriesTotal: bookingSeries.occurrences,
      seriesFollowing: seriesFollowingCount,
    })
    .from(bookings)
    .innerJoin(rooms, eq(bookings.roomId, rooms.id))
    // Left, because most bookings are not part of anything: the join adds the two facts the
    // series tag needs and leaves every other row exactly as it was.
    .leftJoin(bookingSeries, eq(bookings.seriesId, bookingSeries.id))
    .where(and(eq(bookings.userId, actor.id), withinScope, afterCursor))
    .orderBy(
      upcoming ? asc(bookings.startAt) : desc(bookings.startAt),
      upcoming ? asc(bookings.id) : desc(bookings.id),
    )
    .limit(query.limit + 1);

  const hasMore = rows.length > query.limit;
  const page = hasMore ? rows.slice(0, query.limit) : rows;
  const last = page.at(-1);
  const nextCursor =
    hasMore && last !== undefined ? encodeCursor({ startAt: last.startAt, id: last.id }) : null;

  // Which occurrence this is comes out of the office calendar, not out of a count of rows:
  // the anchor and the interval are all it takes, and a cancelled Tuesday leaves the numbers
  // of the Tuesdays after it alone (§14, no. 8).
  const items = page.map(
    ({ seriesId, seriesFirstOfficeDate, seriesTotal, seriesFollowing, ...booking }) => ({
      ...booking,
      series:
        seriesId === null || seriesFirstOfficeDate === null || seriesTotal === null
          ? null
          : {
              id: seriesId,
              position: seriesPositionOf(seriesFirstOfficeDate, officeDateOf(booking.startAt)),
              total: seriesTotal,
              following: seriesFollowing,
            },
    }),
  );

  return { items, nextCursor };
}
