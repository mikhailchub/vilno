import { describe, expect, it } from 'vitest';

import { MAX_SERIES_OCCURRENCES, MIN_SERIES_OCCURRENCES } from '@/contracts/limits';
import { createSeriesBodySchema, SERIES_OCCURRENCE_CHOICES } from '@/contracts/series';
import {
  seriesAnchorPoint,
  seriesOccurrences,
  seriesPositionOf,
  SERIES_INTERVAL_DAYS,
} from '@/domain/series';
import { officeMinuteOf, toOfficeLocal } from '@/domain/time';

import { pick } from './time/helpers';

// Kyiv puts its clocks forward on Sunday 29 March 2026 and back on Sunday 25 October, both
// at 03:00 local time. A weekly series crossing either of those Sundays is the whole reason
// an occurrence is anchored to an office date and a wall-clock minute rather than to an
// interval of 7 × 24 hours.
const at = (date: string, minutes: number): Date => officeMinuteOf(date, minutes);

const TEN = 10 * 60;
const ELEVEN = 11 * 60;

describe('seriesAnchorPoint', () => {
  it('reads the anchor as an office date and two wall-clock minutes', () => {
    expect(
      seriesAnchorPoint({ startAt: at('2026-08-11', TEN), endAt: at('2026-08-11', ELEVEN) }),
    ).toEqual({
      firstOfficeDate: '2026-08-11',
      officeStartMin: TEN,
      officeEndMin: ELEVEN,
    });
  });
});

describe('seriesOccurrences', () => {
  it('returns the whole series, the first occurrence included', () => {
    const occurrences = seriesOccurrences(
      { startAt: at('2026-08-11', TEN), endAt: at('2026-08-11', ELEVEN) },
      8,
    );

    expect(occurrences).toHaveLength(8);
    expect(pick(occurrences, 0).officeDate).toBe('2026-08-11');
    expect(pick(occurrences, 7).officeDate).toBe('2026-09-29');
  });

  it('steps one office week at a time', () => {
    const occurrences = seriesOccurrences(
      { startAt: at('2026-08-11', TEN), endAt: at('2026-08-11', ELEVEN) },
      MIN_SERIES_OCCURRENCES,
    );

    expect(pick(occurrences, 1).officeDate).toBe('2026-08-18');
    expect(SERIES_INTERVAL_DAYS).toBe(7);
  });

  it('keeps every occurrence on the same weekday and the same office wall clock', () => {
    const occurrences = seriesOccurrences(
      { startAt: at('2026-08-11', TEN), endAt: at('2026-08-11', ELEVEN) },
      MAX_SERIES_OCCURRENCES,
    );

    for (const occurrence of occurrences) {
      const start = toOfficeLocal(occurrence.startAt);
      const end = toOfficeLocal(occurrence.endAt);
      expect(start.weekday).toBe(2);
      expect([start.hour, start.minute]).toEqual([10, 0]);
      expect([end.hour, end.minute]).toEqual([11, 0]);
    }
  });

  // The regression this whole design exists to prevent: adding 7 × 24 hours across the March
  // Sunday would land the fourth Tuesday at 09:00 and every one after it an hour early.
  it.each([
    ['the spring change', '2026-03-17'],
    ['the autumn change', '2026-10-13'],
  ])('holds the office wall clock across %s', (_case, first) => {
    const occurrences = seriesOccurrences({ startAt: at(first, TEN), endAt: at(first, ELEVEN) }, 4);

    for (const occurrence of occurrences) {
      expect(toOfficeLocal(occurrence.startAt).hour).toBe(10);
    }
    // The instants themselves do move, which is exactly what a wall-clock anchor means.
    const before = pick(occurrences, 0).startAt.getTime();
    const after = pick(occurrences, 3).startAt.getTime();
    expect((after - before) / (24 * 60 * 60 * 1000)).not.toBe(21);
  });
});

describe('seriesPositionOf', () => {
  it('counts from one at the anchor', () => {
    expect(seriesPositionOf('2026-08-11', '2026-08-11')).toBe(1);
    expect(seriesPositionOf('2026-08-11', '2026-09-29')).toBe(8);
  });

  it('counts across a daylight-saving change without drifting', () => {
    expect(seriesPositionOf('2026-03-17', '2026-04-07')).toBe(4);
  });

  it('refuses a date that is not on the series grid', () => {
    expect(seriesPositionOf('2026-08-11', '2026-08-12')).toBeNull();
    expect(seriesPositionOf('2026-08-11', '2026-08-04')).toBeNull();
  });
});

describe('the series contract', () => {
  const body = {
    roomId: '11111111-1111-4111-8111-111111111111',
    title: 'Sprint review',
    startAt: at('2026-08-11', TEN).toISOString(),
    endAt: at('2026-08-11', ELEVEN).toISOString(),
  };

  it.each([
    ['one occurrence', MIN_SERIES_OCCURRENCES - 1],
    ['thirteen occurrences', MAX_SERIES_OCCURRENCES + 1],
    ['half an occurrence', 2.5],
  ])('refuses %s', (_case, occurrences) => {
    expect(createSeriesBodySchema.safeParse({ ...body, occurrences }).success).toBe(false);
  });

  it.each([MIN_SERIES_OCCURRENCES, MAX_SERIES_OCCURRENCES])('accepts %i occurrences', (count) => {
    expect(createSeriesBodySchema.safeParse({ ...body, occurrences: count }).success).toBe(true);
  });

  // Nothing in the interface can submit 1 or 13 because nothing in the interface names them.
  it('offers exactly the counts the schema accepts', () => {
    expect(SERIES_OCCURRENCE_CHOICES).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const count of SERIES_OCCURRENCE_CHOICES) {
      expect(createSeriesBodySchema.safeParse({ ...body, occurrences: count }).success).toBe(true);
    }
  });
});
