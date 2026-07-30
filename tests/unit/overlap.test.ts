import { describe, expect, it } from 'vitest';

import { overlaps, type Interval } from '@/domain/overlap';

// Plain UTC instants stand in for office wall-time here — overlap() only ever sees the two
// endpoints, so the calendar semantics that produce them are irrelevant to this module.
const instant = (day: number, hour: number, minute = 0): Date =>
  new Date(Date.UTC(2026, 0, day, hour, minute));

const interval = (
  start: readonly [hour: number, minute?: number],
  end: readonly [hour: number, minute?: number],
  day = 5,
): Interval => ({
  start: instant(day, start[0], start[1] ?? 0),
  end: instant(day, end[0], end[1] ?? 0),
});

describe('overlaps', () => {
  it('does not conflict when the first interval touches the start of the second', () => {
    expect(overlaps(interval([9, 0], [10, 0]), interval([10, 0], [11, 0]))).toBe(false);
  });

  it('does not conflict when the first interval touches the end of the second', () => {
    expect(overlaps(interval([10, 0], [11, 0]), interval([9, 0], [10, 0]))).toBe(false);
  });

  it('conflicts on a partial overlap from the left', () => {
    expect(overlaps(interval([9, 0], [10, 30]), interval([10, 0], [11, 0]))).toBe(true);
  });

  it('conflicts on a partial overlap from the right', () => {
    expect(overlaps(interval([10, 0], [11, 0]), interval([9, 0], [10, 30]))).toBe(true);
  });

  it('conflicts on an exact match', () => {
    expect(overlaps(interval([9, 0], [10, 0]), interval([9, 0], [10, 0]))).toBe(true);
  });

  it('conflicts when the second interval is nested inside the first', () => {
    expect(overlaps(interval([9, 0], [12, 0]), interval([10, 0], [11, 0]))).toBe(true);
  });

  it('conflicts when the first interval is nested inside the second', () => {
    expect(overlaps(interval([10, 0], [11, 0]), interval([9, 0], [12, 0]))).toBe(true);
  });

  it('does not conflict across neighbouring days', () => {
    expect(overlaps(interval([9, 0], [19, 0], 5), interval([9, 0], [19, 0], 6))).toBe(false);
  });
});
