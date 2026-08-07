import {
  addOfficeDays,
  officeDateOf,
  officeDaysBetween,
  officeMinuteOf,
  toOfficeLocal,
  type OfficeDate,
} from './time';

// Bonus 8 (§14, no. 8): what a weekly series is, with nothing in it that knows about the
// database or the browser. A series is not a recurrence rule the reader can evaluate later —
// it is this list of occurrences, worked out once and then stored as ordinary bookings.
//
// Every occurrence is pinned to the office wall clock rather than to an interval of time:
// occurrence k is the anchor's office date plus 7k days, re-read at the same hour and minute
// of the office calendar. Adding 7 × 24 hours instead would slide the whole series by an
// hour at a daylight-saving change and quietly move a 10:00 meeting to 09:00 or 11:00.

/** Seven office days between occurrences: weekly is the only recurrence this product has. */
export const SERIES_INTERVAL_DAYS = 7;

/** The first occurrence, as the creation request describes it. */
export interface SeriesAnchor {
  readonly startAt: Date;
  readonly endAt: Date;
}

/** The office-calendar form of the anchor, which is what the series row stores. */
export interface SeriesAnchorPoint {
  readonly firstOfficeDate: OfficeDate;
  readonly officeStartMin: number;
  readonly officeEndMin: number;
}

export interface SeriesOccurrence {
  readonly officeDate: OfficeDate;
  readonly startAt: Date;
  readonly endAt: Date;
}

function officeMinuteAt(instant: Date): number {
  const local = toOfficeLocal(instant);
  return local.hour * 60 + local.minute;
}

/**
 * Reads the anchor as a date and two wall-clock minutes. A booking that crossed office
 * midnight would come back with an end before its start — that is invariant 5's business,
 * not this function's, and the occurrence it produces is rejected like any other.
 */
export function seriesAnchorPoint(anchor: SeriesAnchor): SeriesAnchorPoint {
  return {
    firstOfficeDate: officeDateOf(anchor.startAt),
    officeStartMin: officeMinuteAt(anchor.startAt),
    officeEndMin: officeMinuteAt(anchor.endAt),
  };
}

/**
 * The whole series, first occurrence included, in calendar order. `count` is trusted to be
 * within MIN/MAX_SERIES_OCCURRENCES: the contract schema is where that is decided, and
 * repeating the check here would give the same fact two homes.
 */
export function seriesOccurrences(anchor: SeriesAnchor, count: number): SeriesOccurrence[] {
  const { firstOfficeDate, officeStartMin, officeEndMin } = seriesAnchorPoint(anchor);

  return Array.from({ length: count }, (_unused, index) => {
    const officeDate = addOfficeDays(firstOfficeDate, index * SERIES_INTERVAL_DAYS);
    return {
      officeDate,
      startAt: officeMinuteOf(officeDate, officeStartMin),
      endAt: officeMinuteOf(officeDate, officeEndMin),
    };
  });
}

/**
 * Which occurrence of the series an office date is, counting from 1. Derived from the
 * anchor rather than from how many occurrences still exist, so a cancelled Tuesday does not
 * renumber the ones after it: "3 / 8" keeps meaning the third Tuesday the series asked for.
 *
 * Returns null for a date that is not on the series' own seven-day grid at all.
 */
export function seriesPositionOf(
  firstOfficeDate: OfficeDate,
  officeDate: OfficeDate,
): number | null {
  const days = officeDaysBetween(firstOfficeDate, officeDate);
  if (days < 0 || days % SERIES_INTERVAL_DAYS !== 0) return null;
  return days / SERIES_INTERVAL_DAYS + 1;
}
