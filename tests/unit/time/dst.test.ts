import { describe, expect, it } from 'vitest';

import {
  buildWeekGrid,
  GRID_ROWS_PER_DAY,
  officeWeek,
  officeWorkingWindow,
  SLOTS_PER_DAY,
  weekRange,
} from '@/domain/time';

import { pick } from './helpers';

// Kyiv moves its clocks inside these two weeks of 2026: forward on Sunday 29 March
// (02:00 UTC), back on Sunday 25 October. Both jumps happen at 03:00–04:00 local time,
// outside the 09:00–19:00 window — the invariant the whole grid relies on.
const SPRING_WEEK = ['2026-03-23', '2026-03-29'] as const;
const AUTUMN_WEEK = ['2026-10-19', '2026-10-25'] as const;

const utc = (month: number, day: number, hour: number): Date =>
  new Date(Date.UTC(2026, month - 1, day, hour, 0));

describe('officeWeek', () => {
  it('returns Monday through Sunday around a mid-week anchor', () => {
    expect(officeWeek('2026-03-25')).toEqual([
      '2026-03-23',
      '2026-03-24',
      '2026-03-25',
      '2026-03-26',
      '2026-03-27',
      '2026-03-28',
      '2026-03-29',
    ]);
  });

  it('keeps a Sunday anchor in the same week, not the next one', () => {
    expect(pick(officeWeek('2026-03-29'), 0)).toBe('2026-03-23');
  });

  it('accepts an instant anchor and resolves it in the office calendar', () => {
    expect(officeWeek(utc(3, 25, 12))).toEqual(officeWeek('2026-03-25'));
  });
});

describe('spring transition week', () => {
  it('shifts the UTC projection of the window by one hour between Monday and Sunday', () => {
    expect(officeWorkingWindow('2026-03-23')).toEqual({
      start: utc(3, 23, 7), // 09:00 EET, UTC+2
      end: utc(3, 23, 17),
    });
    expect(officeWorkingWindow('2026-03-29')).toEqual({
      start: utc(3, 29, 6), // 09:00 EEST, UTC+3
      end: utc(3, 29, 16),
    });
  });

  it('still yields exactly 20 bookable slots on every office day', () => {
    const grid = buildWeekGrid({ days: officeWeek(pick(SPRING_WEEK, 0)), userTz: 'Europe/Kyiv' });
    expect(grid.cells).toHaveLength(7 * GRID_ROWS_PER_DAY);
    for (const column of grid.columns) {
      expect(column.cells).toHaveLength(GRID_ROWS_PER_DAY);
      expect(column.cells.filter((cell) => cell.bookable)).toHaveLength(SLOTS_PER_DAY);
    }
  });

  it('keeps every column contiguous — each slot ends where the next one starts', () => {
    const grid = buildWeekGrid({ days: officeWeek(pick(SPRING_WEEK, 0)), userTz: 'Europe/Kyiv' });
    for (const column of grid.columns) {
      for (let i = 1; i < column.cells.length; i += 1) {
        expect(pick(column.cells, i - 1).end).toEqual(pick(column.cells, i).start);
      }
    }
  });
});

describe('autumn transition week', () => {
  it('shifts the UTC projection back by one hour between Monday and Sunday', () => {
    expect(officeWorkingWindow('2026-10-19')).toEqual({
      start: utc(10, 19, 6), // 09:00 EEST, UTC+3
      end: utc(10, 19, 16),
    });
    expect(officeWorkingWindow('2026-10-25')).toEqual({
      start: utc(10, 25, 7), // 09:00 EET, UTC+2
      end: utc(10, 25, 17),
    });
  });

  it('still yields exactly 20 bookable slots on every office day', () => {
    const grid = buildWeekGrid({ days: officeWeek(pick(AUTUMN_WEEK, 0)), userTz: 'Europe/Kyiv' });
    expect(grid.cells).toHaveLength(7 * GRID_ROWS_PER_DAY);
    for (const column of grid.columns) {
      expect(column.cells).toHaveLength(GRID_ROWS_PER_DAY);
      expect(column.cells.filter((cell) => cell.bookable)).toHaveLength(SLOTS_PER_DAY);
    }
  });
});

describe('weekRange', () => {
  it('spans min to max over a spring transition week, not first to last verbatim', () => {
    expect(weekRange(officeWeek(pick(SPRING_WEEK, 0)))).toEqual({
      from: utc(3, 23, 7),
      to: utc(3, 29, 16),
    });
  });

  it('spans min to max over an autumn transition week', () => {
    expect(weekRange(officeWeek(pick(AUTUMN_WEEK, 0)))).toEqual({
      from: utc(10, 19, 6),
      to: utc(10, 25, 17),
    });
  });

  it('collapses to a single working window for one day', () => {
    const window = officeWorkingWindow('2026-07-20');
    expect(weekRange(['2026-07-20'])).toEqual({ from: window.start, to: window.end });
  });

  it('throws on an empty day list', () => {
    expect(() => weekRange([])).toThrow(RangeError);
  });
});
