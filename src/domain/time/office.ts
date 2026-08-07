import { DateTime } from 'luxon';

import {
  GRID_END_MIN,
  GRID_START_MIN,
  OFFICE_TZ,
  SLOT_MIN,
  WORK_END_MIN,
  WORK_START_MIN,
} from './constants';
import type { OfficeDate, OfficeLocal, OfficeLocalInput } from './types';

/** The single place the current instant is read; the rest of the code has no clock. */
export function nowUtc(): Date {
  return new Date();
}

function inOffice(instant: Date): DateTime {
  return DateTime.fromJSDate(instant, { zone: OFFICE_TZ });
}

function isoDateOf(dt: DateTime): OfficeDate {
  const iso = dt.toISODate();
  if (iso === null) {
    throw new RangeError('not a valid instant');
  }
  return iso;
}

/** Office midnight of a 'YYYY-MM-DD' date; anything else — including a datetime — throws. */
function officeMidnight(date: OfficeDate): DateTime {
  const dt = DateTime.fromISO(date, { zone: OFFICE_TZ });
  if (!dt.isValid || dt.toISODate() !== date) {
    throw new RangeError(`not an office date: "${date}"`);
  }
  return dt.startOf('day');
}

// Wall-clock minutes after office midnight, mapped onto a UTC instant. The hour is set, not
// added: adding a duration to midnight walks through a DST jump in real time and lands on
// the wrong wall clock, while set() asks for the wall time itself.
export function officeMinuteOf(date: OfficeDate, minutes: number): Date {
  return officeMidnight(date)
    .set({ hour: Math.floor(minutes / 60), minute: minutes % 60 })
    .toJSDate();
}

export function toOfficeLocal(instant: Date): OfficeLocal {
  const dt = inOffice(instant);
  return {
    y: dt.year,
    m: dt.month,
    d: dt.day,
    hour: dt.hour,
    minute: dt.minute,
    weekday: dt.weekday,
  };
}

export function fromOfficeLocal(local: OfficeLocalInput): Date {
  const dt = DateTime.fromObject(
    { year: local.y, month: local.m, day: local.d, hour: local.hour, minute: local.minute },
    { zone: OFFICE_TZ },
  );
  if (!dt.isValid) {
    throw new RangeError(`not an office wall time: ${JSON.stringify(local)}`);
  }
  return dt.toJSDate();
}

export function officeDateOf(instant: Date): OfficeDate {
  return isoDateOf(inOffice(instant));
}

/** Moves on the office calendar, preserving a date rather than adding 24-hour instants. */
export function addOfficeDays(date: OfficeDate, days: number): OfficeDate {
  if (!Number.isInteger(days)) {
    throw new RangeError('office calendar days must be an integer');
  }
  return isoDateOf(officeMidnight(date).plus({ days }));
}

/**
 * Whole office-calendar days from one date to another; negative when `to` comes first.
 * Calendar days, not 86 400-second blocks — the week containing a daylight-saving change
 * still holds seven of them.
 */
export function officeDaysBetween(from: OfficeDate, to: OfficeDate): number {
  return Math.round(officeMidnight(to).diff(officeMidnight(from), 'days').days);
}

export function officeWorkingWindow(date: OfficeDate): { start: Date; end: Date } {
  return { start: officeMinuteOf(date, WORK_START_MIN), end: officeMinuteOf(date, WORK_END_MIN) };
}

/**
 * What the grid draws for one office day: the working window plus the two hours on either
 * side of it (D25). Nothing may be booked out here — it is the band the reader places the
 * office day against, and the only thing that reads it is the layout.
 */
export function officeGridWindow(date: OfficeDate): { start: Date; end: Date } {
  return { start: officeMinuteOf(date, GRID_START_MIN), end: officeMinuteOf(date, GRID_END_MIN) };
}

/** The seven office dates, Monday through Sunday, of the week containing the anchor. */
export function officeWeek(anchor: Date | OfficeDate): OfficeDate[] {
  const day = officeMidnight(anchor instanceof Date ? officeDateOf(anchor) : anchor);
  const monday = day.minus({ days: day.weekday - 1 });
  return Array.from({ length: 7 }, (_, i) => isoDateOf(monday.plus({ days: i })));
}

// The UTC projection of a set of office days is the min/max over their working windows, not
// the first and last window verbatim: in a DST week different days carry different offsets.
export function weekRange(days: readonly OfficeDate[]): { from: Date; to: Date } {
  const first = days[0];
  if (first === undefined) {
    throw new RangeError('weekRange needs at least one day');
  }
  let { start: from, end: to } = officeWorkingWindow(first);
  for (const day of days.slice(1)) {
    const { start, end } = officeWorkingWindow(day);
    if (start < from) from = start;
    if (to < end) to = end;
  }
  return { from, to };
}

/** ISO week key for URLs, e.g. '2026-W31'; week years differ from calendar years at edges. */
export function isoWeekKey(date: OfficeDate): string {
  return officeMidnight(date).toFormat("kkkk-'W'WW");
}

/** Resolves an ISO week URL key to its office-calendar Monday. Invalid keys stay inert. */
export function parseIsoWeekKey(value: string): OfficeDate | null {
  const match = /^(\d{4})-W(\d{2})$/.exec(value);
  if (match === null) return null;
  const weekYear = Number(match[1]);
  const weekNumber = Number(match[2]);
  const monday = DateTime.fromObject({ weekYear, weekNumber, weekday: 1 }, { zone: OFFICE_TZ });
  if (!monday.isValid || monday.toFormat("kkkk-'W'WW") !== value) return null;
  return isoDateOf(monday);
}

export function isAlignedToSlot(instant: Date): boolean {
  const dt = inOffice(instant);
  return dt.second === 0 && dt.millisecond === 0 && (dt.hour * 60 + dt.minute) % SLOT_MIN === 0;
}

/** Both endpoints inside 09:00–19:00 of the same office day; crossing office midnight fails. */
export function isWithinWorkingHours(start: Date, end: Date): boolean {
  const s = inOffice(start);
  const e = inOffice(end);
  const startMinute = s.hour * 60 + s.minute;
  const endMinute = e.hour * 60 + e.minute;
  return (
    s.isValid &&
    s.toISODate() === e.toISODate() &&
    WORK_START_MIN <= startMinute &&
    endMinute <= WORK_END_MIN
  );
}

export function durationMinutes(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / 60_000;
}

export function durationSeconds(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / 1000;
}

/**
 * An absolute shift, not a wall-clock one: a token that lasts an hour lasts an hour through
 * a DST jump too, which is the opposite of what `officeMinuteOf` is for.
 */
export function addMinutes(instant: Date, minutes: number): Date {
  return DateTime.fromJSDate(instant).plus({ minutes }).toJSDate();
}

export function isFuture(instant: Date): boolean {
  return instant.getTime() > nowUtc().getTime();
}

// Strict ISO-8601 instant parser for API input. The offset is required: fromISO quietly
// interprets a zone-less string in the server's zone, which would let a client submit a wall
// time whose meaning depends on where the server runs. Returns null; callers own the error.
const EXPLICIT_OFFSET = /(?:[Zz]|[+-]\d{2}:?\d{2})$/;

export function parseIsoInstant(value: string): Date | null {
  if (!EXPLICIT_OFFSET.test(value)) {
    return null;
  }
  const dt = DateTime.fromISO(value, { setZone: true });
  return dt.isValid ? dt.toJSDate() : null;
}
