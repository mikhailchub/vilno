import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';

import { buildWeekGrid, officeWeek, weekHasOffsetSplit } from '@/domain/time';

import { pick } from './helpers';

// A week with no clock changes anywhere: Kyiv is on EEST (UTC+3) throughout, the US is on
// summer time as well, so every zone keeps one offset for all seven days.
const JULY_WEEK = officeWeek('2026-07-20');

const localOf = (instant: Date, zone: string): { hour: number; minute: number } => {
  const dt = DateTime.fromJSDate(instant, { zone });
  return { hour: dt.hour, minute: dt.minute };
};

describe('buildWeekGrid', () => {
  it('renders 140 cells for every zone', () => {
    for (const userTz of ['Europe/Kyiv', 'Europe/Berlin', 'Asia/Tokyo', 'America/Los_Angeles']) {
      expect(buildWeekGrid({ days: JULY_WEEK, userTz }).cells).toHaveLength(140);
    }
  });

  it('keeps Kyiv users on their own calendar date with a 09:00 first slot', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'Europe/Kyiv' });
    expect(localOf(pick(grid.cells, 0).start, 'Europe/Kyiv')).toEqual({ hour: 9, minute: 0 });
    expect(grid.cells.every((cell) => cell.userDateShift === 0)).toBe(true);
  });

  it('starts a Berlin day at 08:00 local with no date shift', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'Europe/Berlin' });
    expect(localOf(pick(grid.cells, 0).start, 'Europe/Berlin')).toEqual({ hour: 8, minute: 0 });
    expect(grid.cells.every((cell) => cell.userDateShift === 0)).toBe(true);
  });

  it('maps the office window to 15:00–01:00 for Tokyo, the tail on the next local date', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'Asia/Tokyo' });
    const monday = pick(grid.columns, 0);
    const first = pick(monday.cells, 0);
    const last = pick(monday.cells, 19);

    expect(localOf(first.start, 'Asia/Tokyo')).toEqual({ hour: 15, minute: 0 });
    expect(localOf(last.start, 'Asia/Tokyo')).toEqual({ hour: 0, minute: 30 });
    expect(localOf(last.end, 'Asia/Tokyo')).toEqual({ hour: 1, minute: 0 });
    // The two slots starting at office 18:00 and 18:30 are already past midnight in Japan.
    expect(monday.cells.map((cell) => cell.userDateShift)).toEqual([
      ...Array<number>(18).fill(0),
      1,
      1,
    ]);
  });

  it('starts a Los Angeles day at 23:00 on the previous local date', () => {
    const grid = buildWeekGrid({ days: JULY_WEEK, userTz: 'America/Los_Angeles' });
    const monday = pick(grid.columns, 0);
    const first = pick(monday.cells, 0);

    expect(localOf(first.start, 'America/Los_Angeles')).toEqual({ hour: 23, minute: 0 });
    expect(first.userDateShift).toBe(-1);
    // 09:00 and 09:30 office slots fall before the Pacific midnight; 10:00 lands on it.
    expect(monday.cells.map((cell) => cell.userDateShift)).toEqual([
      -1,
      -1,
      ...Array<number>(18).fill(0),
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
