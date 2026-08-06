import { DateTime, IANAZone } from 'luxon';

export type Locale = 'en' | 'uk';

export type Fmt = 'time' | 'date' | 'dateTime' | 'weekday' | 'numericDate' | 'monthYear';

// 'en' maps to en-GB deliberately: the office runs on a 24-hour clock and the grid axis is
// 24-hour for everyone, so a 12-hour AM/PM rendering would clash with the surrounding UI.
const LOCALE_TAG: Record<Locale, string> = { en: 'en-GB', uk: 'uk-UA' };

const FMT_PATTERN: Record<Fmt, string> = {
  time: 'HH:mm',
  date: 'ccc d LLL',
  dateTime: 'ccc d LLL, HH:mm',
  weekday: 'ccc',
  numericDate: 'dd.MM',
  // Standalone month name, so Ukrainian reads "серпень 2026" and not the genitive a full
  // date would put it in. The subhead over a month of past bookings is the only user.
  monthYear: 'LLLL yyyy',
};

export function formatInZone(instant: Date, tz: string, locale: Locale, fmt: Fmt): string {
  const dt = DateTime.fromJSDate(instant, { zone: tz }).setLocale(LOCALE_TAG[locale]);
  if (!dt.isValid) {
    throw new RangeError(`cannot format in "${tz}"`);
  }
  return dt.toFormat(FMT_PATTERN[fmt]);
}

/** Compact calendar range used between the week controls: `3–9 Aug 2026`. */
export function formatWeekRange(first: Date, last: Date, tz: string, locale: Locale): string {
  const start = DateTime.fromJSDate(first, { zone: tz }).setLocale(LOCALE_TAG[locale]);
  const end = DateTime.fromJSDate(last, { zone: tz }).setLocale(LOCALE_TAG[locale]);
  if (!start.isValid || !end.isValid) {
    throw new RangeError(`cannot format week range in "${tz}"`);
  }
  if (start.year !== end.year) {
    return `${start.toFormat('d LLL yyyy')}–${end.toFormat('d LLL yyyy')}`;
  }
  if (start.month !== end.month) {
    return `${start.toFormat('d LLL')}–${end.toFormat('d LLL yyyy')}`;
  }
  return `${start.toFormat('d')}–${end.toFormat('d LLL yyyy')}`;
}

/** 'UTC+3', 'UTC-7', 'UTC+5:30' — the label next to every rendered time (§6.2). */
export function zoneOffsetLabel(instant: Date, tz: string): string {
  const dt = DateTime.fromJSDate(instant, { zone: tz });
  if (!dt.isValid) {
    throw new RangeError(`cannot label "${tz}"`);
  }
  const sign = dt.offset < 0 ? '-' : '+';
  const hours = Math.trunc(Math.abs(dt.offset) / 60);
  const minutes = Math.abs(dt.offset) % 60;
  return `UTC${sign}${hours}${minutes > 0 ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

// Validates the tz cookie and the ?tz= query parameter — both untrusted input. IANAZone
// checks against the runtime's own zone database, so every name it accepts is a name the
// formatting and grid code can actually resolve, aliases included.
export function isValidTimeZone(tz: string): boolean {
  return IANAZone.isValidZone(tz);
}
