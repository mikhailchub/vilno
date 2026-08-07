import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import {
  buildWeekGrid,
  GRID_ROWS_PER_DAY,
  officeWeek,
  SLOTS_PER_DAY,
  weekHasOffsetSplit,
} from '@/domain/time';

import { pick } from './helpers';

// A week with no clock changes anywhere: Kyiv is on EEST (UTC+3) throughout, the US is on
// summer time as well, so every zone keeps one offset for all seven days.
const JULY_WEEK = officeWeek('2026-07-20');

const localOf = (instant: Date, zone: string): { hour: number; minute: number } => {
  const dt = DateTime.fromJSDate(instant, { zone });
  return { hour: dt.hour, minute: dt.minute };
};

describe('buildWeekGrid', () => {
  it('renders 196 cells for every zone', () => {
    for (const userTz of ['Europe/Kyiv', 'Europe/Berlin', 'Asia/Tokyo', 'America/Los_Angeles']) {
      expect(buildWeekGrid({ days: JULY_WEEK, userTz }).cells).toHaveLength(7 * GRID_ROWS_PER_DAY);
    }
  });

  it('keeps Kyiv users on their own calendar date with a 07:00 first row', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'Europe/Kyiv' });
    expect(localOf(pick(grid.cells, 0).start, 'Europe/Kyiv')).toEqual({ hour: 7, minute: 0 });
    expect(grid.cells.every((cell) => cell.userDateShift === 0)).toBe(true);
  });

  // The rendered band is wider than the window a booking may occupy (D25), and the two are
  // read off different constants: this is what says they still line up.
  it('opens the bookable stretch at 09:00 and closes it at 19:00 office time', () => {
    const monday = pick(buildWeekGrid({ days: JULY_WEEK, userTz: 'Europe/Kyiv' }).columns, 0);
    const bookable = monday.cells.filter((cell) => cell.bookable);

    expect(bookable).toHaveLength(SLOTS_PER_DAY);
    expect(localOf(pick(bookable, 0).start, 'Europe/Kyiv')).toEqual({ hour: 9, minute: 0 });
    expect(localOf(pick(bookable, SLOTS_PER_DAY - 1).end, 'Europe/Kyiv')).toEqual({
      hour: 19,
      minute: 0,
    });
    // One uninterrupted stretch, four rows down from the top and four short of the bottom.
    const bookableRows = monday.cells.filter((cell) => cell.bookable).map((cell) => cell.slotIndex);
    expect(bookableRows).toEqual(Array.from({ length: SLOTS_PER_DAY }, (_, index) => index + 4));
  });

  it('starts a Berlin day at 06:00 local with no date shift', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'Europe/Berlin' });
    expect(localOf(pick(grid.cells, 0).start, 'Europe/Berlin')).toEqual({ hour: 6, minute: 0 });
    expect(grid.cells.every((cell) => cell.userDateShift === 0)).toBe(true);
  });

  it('maps the drawn band to 13:00–03:00 for Tokyo, the tail on the next local date', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'Asia/Tokyo' });
    const monday = pick(grid.columns, 0);
    const first = pick(monday.cells, 0);
    const last = pick(monday.cells, GRID_ROWS_PER_DAY - 1);

    expect(localOf(first.start, 'Asia/Tokyo')).toEqual({ hour: 13, minute: 0 });
    expect(localOf(last.start, 'Asia/Tokyo')).toEqual({ hour: 2, minute: 30 });
    expect(localOf(last.end, 'Asia/Tokyo')).toEqual({ hour: 3, minute: 0 });
    // Office 18:00 is midnight in Japan, so everything from that row down carries +1.
    expect(monday.cells.map((cell) => cell.userDateShift)).toEqual([
      ...Array<number>(22).fill(0),
      ...Array<number>(6).fill(1),
    ]);
  });

  it('starts a Los Angeles day at 21:00 on the previous local date', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'America/Los_Angeles' });
    const monday = pick(grid.columns, 0);
    const first = pick(monday.cells, 0);

    expect(localOf(first.start, 'America/Los_Angeles')).toEqual({ hour: 21, minute: 0 });
    expect(first.userDateShift).toBe(-1);
    // Everything up to office 09:30 falls before the Pacific midnight; 10:00 lands on it.
    expect(monday.cells.map((cell) => cell.userDateShift)).toEqual([
      ...Array<number>(6).fill(-1),
      ...Array<number>(22).fill(0),
    ]);
  });

  it('throws on an unknown user time zone instead of building a silent grid', () => {
    expect(() => buildWeekGrid({ days: JULY_WEEK, userTz: 'Not/AZone' })).toThrow(RangeError);
  });
});

describe('weekHasOffsetSplit', () => {
  it('detects the March week where Kyiv switches and Los Angeles already has', () => {
    expect(weekHasOffsetSplit(officeWeek('2026-03-23'), 'America/Los_Angeles')).toBe(true);
  });

  it('detects the March week where Los Angeles switches mid-window and Kyiv does not', () => {
    expect(weekHasOffsetSplit(officeWeek('2026-03-02'), 'America/Los_Angeles')).toBe(true);
  });

  it('stays quiet for Berlin, which switches on the same date as Kyiv', () => {
    expect(weekHasOffsetSplit(officeWeek('2026-03-23'), 'Europe/Berlin')).toBe(false);
  });

  it('stays quiet in a week with no transitions anywhere', () => {
    expect(weekHasOffsetSplit(JULY_WEEK, 'America/Los_Angeles')).toBe(false);
  });
});
