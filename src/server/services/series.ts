import 'server-only';

import { and, eq, gt, lt, or } from 'drizzle-orm';

import type { BookingView } from '@/contracts/booking';
import type { ErrorCode, ErrorConflict } from '@/contracts/error-codes';
import type { CreateSeriesBody, SeriesView } from '@/contracts/series';
import { checkBookingRules } from '@/domain/booking-rules';
import { overlaps } from '@/domain/overlap';
import { seriesAnchorPoint, seriesOccurrences, type SeriesOccurrence } from '@/domain/series';

import { db } from '../db/client';
import { bookings, bookingSeries, rooms } from '../db/schema';
import { ApiError } from '../http/errors';
import type { AuthUser } from './auth';
import { isExclusionViolation, ruleMessage } from './bookings';
import { assertEmailVerified } from './verification';

/**
 * Bonus 8 (§14, no. 8): a weekly series, created whole or not at all.
 *
 * The refusal policy is the design decision here, not a limitation. A request for eight
 * Tuesdays where two are taken books nothing and says which two. Booking the six that fit
 * would leave the reader with a series they did not ask for and no way to tell which weeks
 * they now own without reading the grid week by week.
 *
 * Correctness and the quality of the message are two different jobs done by two different
 * things (§7). The pre-flight below exists so the answer can name every clashing date at
 * once; the exclusion constraint on `bookings` is what actually makes overlap impossible,
 * and it would still hold if the pre-flight were deleted.
 */

/** One booking already standing where an occurrence wants to be. */
interface Clash {
  readonly startAt: Date;
  readonly endAt: Date;
  readonly title: string;
}

function refusedDates(
  code: ErrorCode,
  message: string,
  conflicts: readonly ErrorConflict[],
): ApiError {
  return new ApiError(code, message, undefined, undefined, conflicts);
}

/**
 * Every conflicting date in one query. One disjunct per occurrence, each of them the same
 * half-open comparison a single booking makes (§5, invariant 8), so the two paths cannot
 * come to different conclusions about what an overlap is. At most twelve of them, and
 * bookings_room_start_idx serves each.
 */
async function preflight(
  roomId: string,
  occurrences: readonly SeriesOccurrence[],
): Promise<Clash[]> {
  return db()
    .select({ startAt: bookings.startAt, endAt: bookings.endAt, title: bookings.title })
    .from(bookings)
    .where(
      and(
        eq(bookings.roomId, roomId),
        or(
          ...occurrences.map((occurrence) =>
            and(lt(bookings.startAt, occurrence.endAt), gt(bookings.endAt, occurrence.startAt)),
          ),
        ),
      ),
    );
}

/**
 * Turns the clashing bookings back into the dates the reader asked for. The database found
 * the conflicts; this only decides which occurrence each one lands on, over at most twelve
 * rows, so that the message reads "these Tuesdays" rather than "these bookings".
 */
function conflictsFrom(
  occurrences: readonly SeriesOccurrence[],
  clashes: readonly Clash[],
): ErrorConflict[] {
  return occurrences.flatMap((occurrence) => {
    const clash = clashes.find((candidate) =>
      overlaps(
        { start: candidate.startAt, end: candidate.endAt },
        { start: occurrence.startAt, end: occurrence.endAt },
      ),
    );
    return clash === undefined
      ? []
      : [
          {
            officeDate: occurrence.officeDate,
            startAt: occurrence.startAt.toISOString(),
            title: clash.title,
          },
        ];
  });
}

/**
 * Checks every occurrence against the pure invariants (§7, step 2).
 *
 * The first occurrence is checked apart from the rest because its failures are the ordinary
 * failures of a single booking — a title too long, a slot in the past — and belong under the
 * field that caused them. Only a later occurrence failing on its own is a per-date problem,
 * and that is what the date list is for.
 */
function assertOccurrencesBookable(title: string, occurrences: readonly SeriesOccurrence[]): void {
  const [anchor, ...rest] = occurrences;
  if (anchor === undefined) return;

  const [violation] = checkBookingRules({ title, ...anchor });
  if (violation !== undefined) {
    throw new ApiError(violation.code, ruleMessage(violation.code), {
      [violation.field]: ruleMessage(violation.code),
    });
  }

  const refused = rest.flatMap((occurrence) => {
    const [broken] = checkBookingRules({ title, ...occurrence });
    return broken === undefined ? [] : [{ occurrence, code: broken.code }];
  });
  const first = refused[0];
  if (first === undefined) return;

  throw refusedDates(
    first.code,
    ruleMessage(first.code),
    refused.map(({ occurrence }) => ({
      officeDate: occurrence.officeDate,
      startAt: occurrence.startAt.toISOString(),
    })),
  );
}

const SERIES_TAKEN = 'Some of those dates are already booked.';

/**
 * Creates a whole weekly series, in the order §7 fixes: pure invariants for every
 * occurrence, then the room, then one pre-flight for all the dates, then one transaction
 * that writes the series row and all of its bookings together.
 */
export async function createSeries(actor: AuthUser, input: CreateSeriesBody): Promise<SeriesView> {
  assertEmailVerified(actor);

  const occurrences = seriesOccurrences(input, input.occurrences);
  assertOccurrencesBookable(input.title, occurrences);

  const [room] = await db()
    .select({ id: rooms.id })
    .from(rooms)
    .where(eq(rooms.id, input.roomId))
    .limit(1);
  if (room === undefined) {
    throw new ApiError('ROOM_NOT_FOUND', 'The requested room does not exist.');
  }

  const clashes = await preflight(input.roomId, occurrences);
  if (clashes.length > 0) {
    throw refusedDates('SLOT_TAKEN', SERIES_TAKEN, conflictsFrom(occurrences, clashes));
  }

  const anchor = seriesAnchorPoint(input);
  try {
    const written = await db().transaction(async (tx) => {
      const [series] = await tx
        .insert(bookingSeries)
        .values({
          userId: actor.id,
          roomId: input.roomId,
          title: input.title,
          firstOfficeDate: anchor.firstOfficeDate,
          officeStartMin: anchor.officeStartMin,
          officeEndMin: anchor.officeEndMin,
          occurrences: input.occurrences,
        })
        .returning({ id: bookingSeries.id });
      if (series === undefined) {
        throw new ApiError('INTERNAL_ERROR', 'The series could not be stored.');
      }

      // One INSERT for every occurrence. Any violation — the exclusion constraint above all
      // — takes the whole statement down, and with it the series row, so a refused series
      // never leaves a partial week behind.
      const rows = await tx
        .insert(bookings)
        .values(
          occurrences.map((occurrence) => ({
            roomId: input.roomId,
            userId: actor.id,
            title: input.title,
            startAt: occurrence.startAt,
            endAt: occurrence.endAt,
            seriesId: series.id,
          })),
        )
        .returning({
          id: bookings.id,
          roomId: bookings.roomId,
          userId: bookings.userId,
          title: bookings.title,
          startAt: bookings.startAt,
          endAt: bookings.endAt,
          seriesId: bookings.seriesId,
        });

      return { seriesId: series.id, rows };
    });

    const bookingViews: BookingView[] = written.rows.map((row) => ({
      ...row,
      authorName: actor.name,
    }));
    return { seriesId: written.seriesId, bookings: bookingViews };
  } catch (error) {
    if (!isExclusionViolation(error)) throw error;

    // Somebody booked one of these dates between the pre-flight and the INSERT. The
    // transaction has already rolled back by the time this runs — it has to have, since
    // PostgreSQL answers 25P02 to anything sent inside a failed one — so the second
    // pre-flight is a fresh statement and there is exactly one of them, never a retry loop.
    //
    // An empty answer means the competitor cancelled again in the meantime. The refusal
    // stands: this request did not write anything, and the reader is told to try again
    // rather than shown a list of dates that are no longer taken.
    const fresh = await preflight(input.roomId, occurrences);
    throw refusedDates('SLOT_TAKEN', SERIES_TAKEN, conflictsFrom(occurrences, fresh));
  }
}
