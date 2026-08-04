import { describe, expect, it } from 'vitest';

import {
  formatInZone,
  formatWeekRange,
  isoWeekKey,
  isValidTimeZone,
  zoneOffsetLabel,
} from '@/domain/time';

const summer = new Date(Date.UTC(2026, 6, 20, 6, 0)); // Mon 20 Jul, 09:00 office time
const winter = new Date(Date.UTC(2026, 0, 20, 8, 0));

describe('isValidTimeZone', () => {
  it('accepts real IANA names', () => {
    expect(isValidTimeZone('Europe/Kyiv')).toBe(true);
    expect(isValidTimeZone('Asia/Tokyo')).toBe(true);
  });

  it('rejects a made-up zone', () => {
    expect(isValidTimeZone('Not/AZone')).toBe(false);
  });

  it('rejects an injection attempt', () => {
    expect(isValidTimeZone('; DROP TABLE')).toBe(false);
  });

  it('rejects an empty string', () => {
    expect(isValidTimeZone('')).toBe(false);
  });
});

describe('zoneOffsetLabel', () => {
  it('labels Kyiv with the seasonal offset', () => {
    expect(zoneOffsetLabel(summer, 'Europe/Kyiv')).toBe('UTC+3');
    expect(zoneOffsetLabel(winter, 'Europe/Kyiv')).toBe('UTC+2');
  });

  it('labels a negative offset', () => {
    expect(zoneOffsetLabel(summer, 'America/Los_Angeles')).toBe('UTC-7');
    expect(zoneOffsetLabel(winter, 'America/Los_Angeles')).toBe('UTC-8');
  });

  it('keeps the minutes of a half-hour zone', () => {
    expect(zoneOffsetLabel(summer, 'Asia/Kolkata')).toBe('UTC+5:30');
  });

  it('labels UTC itself as UTC+0', () => {
    expect(zoneOffsetLabel(summer, 'Etc/UTC')).toBe('UTC+0');
  });

  it('throws on an unknown zone', () => {
    expect(() => zoneOffsetLabel(summer, 'Not/AZone')).toThrow(RangeError);
  });
});

describe('isoWeekKey', () => {
  it('formats a plain mid-year week', () => {
    expect(isoWeekKey('2026-07-22')).toBe('2026-W30');
  });

  it('uses the ISO week year at the calendar boundary', () => {
    // 1 January 2027 is a Friday, so it still belongs to the last week of 2026.
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53');
  });
});

describe('formatInZone', () => {
  it('renders the time of an instant in the requested zone', () => {
    expect(formatInZone(summer, 'Asia/Tokyo', 'en', 'time')).toBe('15:00');
    expect(formatInZone(summer, 'America/Los_Angeles', 'en', 'time')).toBe('23:00');
  });

  it('renders dates in both locales', () => {
    expect(formatInZone(summer, 'Europe/Kyiv', 'en', 'date')).toBe('Mon 20 Jul');
    expect(formatInZone(summer, 'Europe/Kyiv', 'uk', 'date')).toBe('пн 20 лип.');
  });

  it('renders compact grid header parts', () => {
    expect(formatInZone(summer, 'Europe/Kyiv', 'en', 'weekday')).toBe('Mon');
    expect(formatInZone(summer, 'Europe/Kyiv', 'en', 'numericDate')).toBe('20.07');
  });

  it('renders a combined date and time', () => {
    expect(formatInZone(summer, 'Europe/Kyiv', 'en', 'dateTime')).toBe('Mon 20 Jul, 09:00');
  });

  it('throws on an unknown zone', () => {
    expect(() => formatInZone(summer, 'Not/AZone', 'en', 'time')).toThrow(RangeError);
  });
});

describe('formatWeekRange', () => {
  it('compresses a range within one month', () => {
    expect(
      formatWeekRange(
        new Date(Date.UTC(2026, 7, 3, 6)),
        new Date(Date.UTC(2026, 7, 9, 6)),
        'Europe/Kyiv',
        'en',
      ),
    ).toBe('3–9 Aug 2026');
  });

  it('keeps both month names across a month boundary', () => {
    expect(
      formatWeekRange(
        new Date(Date.UTC(2026, 6, 27, 6)),
        new Date(Date.UTC(2026, 7, 2, 6)),
        'Europe/Kyiv',
        'en',
      ),
    ).toBe('27 Jul–2 Aug 2026');
  });
});
