import 'server-only';

import { cookies } from 'next/headers';

import { TIME_ZONE_COOKIE } from '@/contracts/timezone';
import { isValidTimeZone, OFFICE_TZ } from '@/domain/time';

export type TimeZoneQuery = string | string[] | undefined;

/**
 * Applies the server-side precedence from §6.4. Only validated input enters rendering; when
 * neither supplied signal is valid, a supplied value falls back to the office zone.
 */
export function selectTimeZone(query: TimeZoneQuery, cookie: string | undefined): string | null {
  if (typeof query === 'string' && isValidTimeZone(query)) {
    return query;
  }
  if (cookie !== undefined && isValidTimeZone(cookie)) {
    return cookie;
  }
  return query === undefined && cookie === undefined ? null : OFFICE_TZ;
}

/** Reads preferences during server rendering; the client alone owns writing the tz cookie. */
export async function resolveUserTimeZone(query: TimeZoneQuery): Promise<string | null> {
  const cookie = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
  return selectTimeZone(query, cookie);
}
