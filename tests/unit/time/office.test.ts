import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  addMinutes,
  addOfficeDays,
  durationMinutes,
  durationSeconds,
  fromOfficeLocal,
  isAlignedToSlot,
  isFuture,
  isWithinWorkingHours,
  officeDateOf,
  parseIsoInstant,
  parseIsoWeekKey,
  toOfficeLocal,
} from '@/domain/time';

// Kyiv is UTC+3 (EEST) in July, so office wall time maps to UTC by subtracting three hours.
// Expectations are built from raw UTC instants on purpose: they must not depend on the
// conversions of the module under test.
const office = (hour: number, minute = 0, day = 20, second = 0, ms = 0): Date =>
  new Date(Date.UTC(2026, 6, day, hour - 3, minute, second, ms));

describe('isAlignedToSlot', () => {
  it('accepts a full hour', () => {
    expect(isAlignedToSlot(office(10, 0))).toBe(true);
  });

  it('accepts a half hour', () => {
    expect(isAlignedToSlot(office(10, 30))).toBe(true);
  });

  it('rejects a quarter hour', () => {
    expect(isAlignedToSlot(office(10, 15))).toBe(false);
  });

  it('rejects stray seconds on an otherwise aligned instant', () => {
    expect(isAlignedToSlot(office(10, 0, 20, 30))).toBe(false);
  });

  it('rejects stray milliseconds on an otherwise aligned instant', () => {
    expect(isAlignedToSlot(office(10, 0, 20, 0, 500))).toBe(false);
  });
});

describe('isWithinWorkingHours', () => {
  it('accepts a booking starting exactly at 09:00', () => {
    expect(isWithinWorkingHours(office(9, 0), office(10, 0))).toBe(true);
  });

  it('accepts a booking ending exactly at 19:00', () => {
    expect(isWithinWorkingHours(office(18, 30), office(19, 0))).toBe(true);
  });

  it('accepts the full 09:00–19:00 window', () => {
    expect(isWithinWorkingHours(office(9, 0), office(19, 0))).toBe(true);
  });

  it('rejects a booking starting at 08:30', () => {
    expect(isWithinWorkingHours(office(8, 30), office(9, 30))).toBe(false);
  });

  it('rejects a booking ending at 19:30', () => {
    expect(isWithinWorkingHours(office(18, 30), office(19, 30))).toBe(false);
  });

  it('rejects a booking entirely before the window', () => {
    expect(isWithinWorkingHours(office(8, 0), office(8, 30))).toBe(false);
  });

  it('rejects a booking crossing the office midnight', () => {
    expect(isWithinWorkingHours(office(18, 0, 24), office(10, 0, 25))).toBe(false);
  });
});

describe('durationMinutes', () => {
  it('computes the 30-minute lower invariant bound', () => {
    expect(durationMinutes(office(10, 0), office(10, 30))).toBe(30);
  });

  it('computes the 4-hour upper invariant bound', () => {
    expect(durationMinutes(office(10, 0), office(14, 0))).toBe(240);
  });

  it('computes 15 minutes, below the allowed range', () => {
    expect(durationMinutes(office(10, 0), office(10, 15))).toBe(15);
  });

  it('computes 4 hours 30 minutes, above the allowed range', () => {
    expect(durationMinutes(office(10, 0), office(14, 30))).toBe(270);
  });

  it('is negative for a reversed interval', () => {
    expect(durationMinutes(office(10, 30), office(10, 0))).toBe(-30);
  });
});

describe('durationSeconds', () => {
  it('measures the resend cooldown window', () => {
    expect(durationSeconds(office(10, 0), office(10, 1))).toBe(60);
  });

  it('is negative for a reversed interval, so a clock that moved back reads as not elapsed', () => {
    expect(durationSeconds(office(10, 1), office(10, 0))).toBe(-60);
  });
});

describe('addMinutes', () => {
  it('shifts by an absolute duration', () => {
    expect(addMinutes(office(10, 0), 60).getTime()).toBe(office(11, 0).getTime());
  });

  it('leaves the instant it was given alone', () => {
    const start = office(10, 0);
    addMinutes(start, 60);
    expect(start.getTime()).toBe(office(10, 0).getTime());
  });

  // A token that lasts an hour lasts an hour, DST or not: this is the opposite of
  // officeMinuteOf, which asks for a wall time and lets the offset land where it lands.
  it('crosses the spring transition as sixty real minutes, not as a wall-clock hour', () => {
    // 2026-03-29, Kyiv jumps 03:00 → 04:00 local. 00:30 UTC is 02:30 local, before the jump.
    const before = new Date(Date.UTC(2026, 2, 29, 0, 30));
    const after = addMinutes(before, 60);

    expect(after.getTime() - before.getTime()).toBe(60 * 60 * 1000);
    expect(after.toISOString()).toBe('2026-03-29T01:30:00.000Z');
  });
});

describe('isFuture', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(office(12, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts an instant one minute ahead of the server clock', () => {
    expect(isFuture(office(12, 1))).toBe(true);
  });

  it('rejects an instant one minute behind the server clock', () => {
    expect(isFuture(office(11, 59))).toBe(false);
  });

  it('rejects the present instant — the start must be strictly in the future', () => {
    expect(isFuture(office(12, 0))).toBe(false);
  });
});

describe('toOfficeLocal / fromOfficeLocal', () => {
  it('breaks a summer instant into office wall time with the ISO weekday', () => {
    expect(toOfficeLocal(office(10, 0))).toEqual({
      y: 2026,
      m: 7,
      d: 20,
      hour: 10,
      minute: 0,
      weekday: 1, // 2026-07-20 is a Monday
    });
  });

  it('breaks a winter instant using the UTC+2 offset', () => {
    expect(toOfficeLocal(new Date(Date.UTC(2026, 0, 20, 8, 0)))).toEqual({
      y: 2026,
      m: 1,
      d: 20,
      hour: 10,
      minute: 0,
      weekday: 2, // 2026-01-20 is a Tuesday
    });
  });

  it('pins office wall time back onto the matching UTC instant', () => {
    expect(fromOfficeLocal({ y: 2026, m: 7, d: 20, hour: 10, minute: 0 })).toEqual(office(10, 0));
  });

  it('throws on a wall time that no calendar contains', () => {
    expect(() => fromOfficeLocal({ y: 2026, m: 13, d: 1, hour: 10, minute: 0 })).toThrow(
      RangeError,
    );
  });
});

describe('officeDateOf', () => {
  it('uses the office calendar, not UTC, to pick the date', () => {
    // 22:30 UTC is already 01:30 of the next office day in summer.
    expect(officeDateOf(new Date(Date.UTC(2026, 6, 20, 22, 30)))).toBe('2026-07-21');
  });

  it('moves by office calendar dates across month and DST boundaries', () => {
    expect(addOfficeDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addOfficeDays('2026-04-01', -2)).toBe('2026-03-30');
  });

  it('refuses fractional office calendar days', () => {
    expect(() => addOfficeDays('2026-07-20', 0.5)).toThrow(RangeError);
  });
});

describe('parseIsoInstant', () => {
  it('parses an instant with an explicit offset', () => {
    expect(parseIsoInstant('2026-07-20T13:00:00+03:00')).toEqual(office(13, 0));
  });

  it('parses a zulu instant', () => {
    expect(parseIsoInstant('2026-07-20T10:00:00Z')).toEqual(office(13, 0));
  });

  it('rejects a zone-less wall time', () => {
    expect(parseIsoInstant('2026-07-20T13:00:00')).toBeNull();
  });

  it('rejects garbage', () => {
    expect(parseIsoInstant('not-an-instantZ')).toBeNull();
  });

  it('rejects an empty string', () => {
    expect(parseIsoInstant('')).toBeNull();
  });
});

describe('parseIsoWeekKey', () => {
  it('resolves a regular ISO week to its office Monday', () => {
    expect(parseIsoWeekKey('2026-W31')).toBe('2026-07-27');
  });

  it('uses the ISO week-year at calendar-year boundaries', () => {
    expect(parseIsoWeekKey('2026-W01')).toBe('2025-12-29');
  });

  it.each(['2026-W00', '2026-W54', '2026-W1', 'W31', 'not-a-week'])(
    'rejects invalid URL week %s',
    (value) => {
      expect(parseIsoWeekKey(value)).toBeNull();
    },
  );
});
