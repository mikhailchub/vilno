import { describe, expect, it } from 'vitest';

import { createBookingBodySchema } from '@/contracts/booking';
import { ERROR_CODES, ERROR_STATUS, errorEnvelopeSchema } from '@/contracts/error-codes';
import {
  DURATION_MAX_MINUTES,
  DURATION_MIN_MINUTES,
  MAX_SERIES_OCCURRENCES,
  MIN_SERIES_OCCURRENCES,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RANGE_MAX_DAYS,
  TITLE_MAX_LENGTH,
  TITLE_MIN_LENGTH,
} from '@/contracts/limits';
import { roomsQuerySchema } from '@/contracts/rooms';
import { scheduleRangeQuerySchema } from '@/contracts/schedule';

const ROOM_ID = '3f1d3c1e-9d3b-4f9a-8f5e-2b7a4c6d8e9f';

const bookingBody = (overrides: Record<string, unknown> = {}) => ({
  roomId: ROOM_ID,
  title: 'Weekly sync',
  startAt: '2026-07-20T10:00:00+03:00',
  endAt: '2026-07-20T10:30:00+03:00',
  ...overrides,
});

describe('createBookingBodySchema', () => {
  it('parses a valid body into Date instants', () => {
    const parsed = createBookingBodySchema.parse(bookingBody());
    expect(parsed.startAt).toEqual(new Date(Date.UTC(2026, 6, 20, 7, 0)));
    expect(parsed.endAt).toEqual(new Date(Date.UTC(2026, 6, 20, 7, 30)));
  });

  it('treats the same instant in different offsets as equal', () => {
    const kyiv = createBookingBodySchema.parse(bookingBody());
    const zulu = createBookingBodySchema.parse(
      bookingBody({ startAt: '2026-07-20T07:00:00Z', endAt: '2026-07-20T07:30:00Z' }),
    );
    expect(zulu.startAt).toEqual(kyiv.startAt);
    expect(zulu.endAt).toEqual(kyiv.endAt);
  });

  it('trims the title, leaving its length to the domain rule that owns TITLE_INVALID', () => {
    expect(createBookingBodySchema.parse(bookingBody({ title: '  Sync  ' })).title).toBe('Sync');
    expect(createBookingBodySchema.safeParse(bookingBody({ title: '   ' })).success).toBe(true);
    const long = 'a'.repeat(TITLE_MAX_LENGTH + 1);
    expect(createBookingBodySchema.safeParse(bookingBody({ title: long })).success).toBe(true);
  });

  it('rejects a room id that is not a uuid', () => {
    expect(createBookingBodySchema.safeParse(bookingBody({ roomId: '42' })).success).toBe(false);
  });

  it('rejects a zone-less start instant', () => {
    const body = bookingBody({ startAt: '2026-07-20T10:00:00' });
    expect(createBookingBodySchema.safeParse(body).success).toBe(false);
  });
});

describe('scheduleRangeQuerySchema', () => {
  it('parses an ordered range', () => {
    const parsed = scheduleRangeQuerySchema.parse({
      from: '2026-07-20T00:00:00Z',
      to: '2026-07-27T00:00:00Z',
    });
    expect(parsed.from.getTime()).toBeLessThan(parsed.to.getTime());
  });

  it('rejects a reversed range', () => {
    const result = scheduleRangeQuerySchema.safeParse({
      from: '2026-07-27T00:00:00Z',
      to: '2026-07-20T00:00:00Z',
    });
    expect(result.success).toBe(false);
  });
});

describe('roomsQuerySchema', () => {
  it('coerces a query-string capacity to a number', () => {
    expect(roomsQuerySchema.parse({ minCapacity: '4' }).minCapacity).toBe(4);
  });

  it('allows the filter to be absent', () => {
    expect(roomsQuerySchema.parse({}).minCapacity).toBeUndefined();
  });

  it('rejects a non-positive capacity', () => {
    expect(roomsQuerySchema.safeParse({ minCapacity: '0' }).success).toBe(false);
  });

  it('rejects a non-numeric capacity', () => {
    expect(roomsQuerySchema.safeParse({ minCapacity: 'lots' }).success).toBe(false);
  });
});

describe('error codes', () => {
  // Closed on purpose (§8): the count is asserted so that adding a code is a decision
  // somebody takes, rather than something that happens on the way to shipping a feature.
  it('is the closed 19-code list', () => {
    expect(ERROR_CODES).toHaveLength(19);
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
  });

  it('maps every code onto a contract status', () => {
    const allowed = new Set([400, 401, 403, 404, 409, 429, 500]);
    for (const code of ERROR_CODES) {
      expect(allowed.has(ERROR_STATUS[code]), `${code} → ${ERROR_STATUS[code]}`).toBe(true);
    }
  });

  it('accepts a well-formed envelope', () => {
    const envelope = {
      error: { code: 'SLOT_TAKEN', message: 'taken', fieldErrors: { startAt: 'busy' } },
    };
    expect(errorEnvelopeSchema.safeParse(envelope).success).toBe(true);
  });

  it('rejects a code from outside the list', () => {
    const envelope = { error: { code: 'SOMETHING_ELSE', message: 'nope' } };
    expect(errorEnvelopeSchema.safeParse(envelope).success).toBe(false);
  });
});

describe('limits', () => {
  it('pins the §5 and §8 numbers', () => {
    expect([TITLE_MIN_LENGTH, TITLE_MAX_LENGTH]).toEqual([1, 100]);
    expect([DURATION_MIN_MINUTES, DURATION_MAX_MINUTES]).toEqual([30, 240]);
    expect(RANGE_MAX_DAYS).toBe(31);
    expect([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH]).toEqual([8, 72]);
    expect(NAME_MAX_LENGTH).toBe(80);
    expect([MIN_SERIES_OCCURRENCES, MAX_SERIES_OCCURRENCES]).toEqual([2, 12]);
  });
});
