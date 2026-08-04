import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { checkBookingRules, type BookingRuleError } from '@/domain/booking-rules';
import { TITLE_MAX_LENGTH } from '@/contracts/limits';

// Kyiv is UTC+3 (EEST) in July, so office wall time maps to UTC by subtracting three hours.
// 20 July 2026 is a Monday. Instants are built raw so the fixtures do not depend on the
// conversions the rules themselves rely on.
const office = (hour: number, minute = 0, day = 20): Date =>
  new Date(Date.UTC(2026, 6, day, hour - 3, minute));

const candidate = (overrides: Partial<{ title: string; startAt: Date; endAt: Date }> = {}) => ({
  title: 'Weekly sync',
  startAt: office(10, 0),
  endAt: office(11, 0),
  ...overrides,
});

const first = (errors: BookingRuleError[]): BookingRuleError | undefined => errors[0];

describe('checkBookingRules', () => {
  // Eight in the morning: everything inside the working day is still ahead of the clock,
  // so the future rule never fires by accident in the cases that are not about it.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(office(8, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('accepts an ordinary hour inside the office day', () => {
    expect(checkBookingRules(candidate())).toEqual([]);
  });

  describe('title (invariant 1)', () => {
    it('rejects a title that is empty after trimming', () => {
      expect(first(checkBookingRules(candidate({ title: '   ' })))).toEqual({
        code: 'TITLE_INVALID',
        field: 'title',
      });
    });

    it('rejects a title one character beyond the limit', () => {
      const title = 'a'.repeat(TITLE_MAX_LENGTH + 1);
      expect(first(checkBookingRules(candidate({ title })))).toEqual({
        code: 'TITLE_INVALID',
        field: 'title',
      });
    });

    it('accepts the shortest and the longest allowed titles', () => {
      expect(checkBookingRules(candidate({ title: 'x' }))).toEqual([]);
      expect(checkBookingRules(candidate({ title: 'a'.repeat(TITLE_MAX_LENGTH) }))).toEqual([]);
    });
  });

  describe('slot alignment (invariant 2)', () => {
    it('names the start when the start is off the half hour', () => {
      const errors = checkBookingRules(candidate({ startAt: office(10, 15) }));
      expect(first(errors)).toEqual({ code: 'NOT_ALIGNED', field: 'startAt' });
    });

    it('names the end when only the end is off the half hour', () => {
      const errors = checkBookingRules(candidate({ endAt: office(10, 45) }));
      expect(first(errors)).toEqual({ code: 'NOT_ALIGNED', field: 'endAt' });
    });
  });

  describe('duration (invariant 3)', () => {
    it('accepts exactly thirty minutes and exactly four hours', () => {
      expect(checkBookingRules(candidate({ endAt: office(10, 30) }))).toEqual([]);
      expect(checkBookingRules(candidate({ endAt: office(14, 0) }))).toEqual([]);
    });

    it('rejects four and a half hours', () => {
      const errors = checkBookingRules(candidate({ startAt: office(9, 0), endAt: office(13, 30) }));
      expect(first(errors)).toEqual({ code: 'DURATION_INVALID', field: 'endAt' });
    });

    it('rejects a zero-length interval', () => {
      const errors = checkBookingRules(candidate({ endAt: office(10, 0) }));
      expect(first(errors)).toEqual({ code: 'DURATION_INVALID', field: 'endAt' });
    });

    it('rejects an interval that ends before it starts', () => {
      const errors = checkBookingRules(candidate({ startAt: office(11, 0), endAt: office(10, 0) }));
      expect(first(errors)).toEqual({ code: 'DURATION_INVALID', field: 'endAt' });
    });
  });

  describe('working hours (invariants 4 and 5)', () => {
    it('accepts the first and the last slot of the day', () => {
      expect(checkBookingRules(candidate({ startAt: office(9, 0), endAt: office(9, 30) }))).toEqual(
        [],
      );
      expect(
        checkBookingRules(candidate({ startAt: office(18, 30), endAt: office(19, 0) })),
      ).toEqual([]);
    });

    it('names the start when the day has not opened yet', () => {
      const errors = checkBookingRules(candidate({ startAt: office(8, 30), endAt: office(9, 30) }));
      expect(first(errors)).toEqual({ code: 'OUTSIDE_WORKING_HOURS', field: 'startAt' });
    });

    it('names the end when it runs past closing time', () => {
      const errors = checkBookingRules(
        candidate({ startAt: office(18, 30), endAt: office(19, 30) }),
      );
      expect(first(errors)).toEqual({ code: 'OUTSIDE_WORKING_HOURS', field: 'endAt' });
    });

    it('rejects an interval crossing office midnight', () => {
      const errors = checkBookingRules(candidate({ startAt: office(23, 0), endAt: office(25, 0) }));
      expect(first(errors)).toEqual({ code: 'OUTSIDE_WORKING_HOURS', field: 'startAt' });
    });
  });

  describe('future start (invariant 6)', () => {
    it('rejects yesterday', () => {
      const errors = checkBookingRules(
        candidate({ startAt: office(10, 0, 19), endAt: office(11, 0, 19) }),
      );
      expect(errors).toEqual([{ code: 'IN_THE_PAST', field: 'startAt' }]);
    });

    it('rejects a start that is exactly now', () => {
      vi.setSystemTime(office(10, 0));
      expect(first(checkBookingRules(candidate()))).toEqual({
        code: 'IN_THE_PAST',
        field: 'startAt',
      });
    });
  });

  it('reports the title before the clock when a past slot also has no title', () => {
    const errors = checkBookingRules(
      candidate({ title: '', startAt: office(10, 0, 19), endAt: office(11, 0, 19) }),
    );

    expect(errors.map((error) => error.code)).toEqual(['TITLE_INVALID', 'IN_THE_PAST']);
  });
});
