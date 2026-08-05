import 'server-only';

import { cookies, headers } from 'next/headers';
import { cache } from 'react';

import { LOCALE_COOKIE } from '@/contracts/locale';
import type { Locale } from '@/domain/time';

import { env } from './env';

/**
 * The primary language subtag with the highest `q` that we actually have a dictionary for,
 * or null when the header names none. `Accept-Language` entries arrive most-preferred first
 * only by convention; the `q` parameter is the actual tiebreaker (§9.1).
 */
function fromAcceptLanguage(header: string): Locale | null {
  const ranked = header
    .split(',')
    .map((entry) => {
      const [tag, ...params] = entry.trim().split(';');
      const qParam = params.find((param) => param.trim().startsWith('q='));
      const q = qParam === undefined ? 1 : Number(qParam.trim().slice(2));
      const primary = (tag ?? '').trim().split('-')[0]?.toLowerCase() ?? '';
      return { primary, q: Number.isFinite(q) ? q : 0 };
    })
    .sort((a, b) => b.q - a.q);

  const match = ranked.find((entry) => entry.primary === 'en' || entry.primary === 'uk');
  return match === undefined ? null : (match.primary as Locale);
}

/**
 * Applies the resolution order from §9.1: a `locale` cookie wins outright, then
 * `Accept-Language`, then the deployment default. Unlike the timezone (§6.4) both signals
 * are already available on the server, so there is no bootstrap render to account for.
 */
export function selectLocale(
  cookie: string | undefined,
  acceptLanguage: string | undefined,
  fallback: Locale,
): Locale {
  if (cookie === 'en' || cookie === 'uk') {
    return cookie;
  }
  const fromHeader = acceptLanguage === undefined ? null : fromAcceptLanguage(acceptLanguage);
  return fromHeader ?? fallback;
}

/** Reads preferences during server rendering; the client alone owns writing the cookie. */
export const resolveLocale = cache(async (): Promise<Locale> => {
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  const acceptLanguage = (await headers()).get('accept-language') ?? undefined;
  return selectLocale(cookie, acceptLanguage, env().DEFAULT_LOCALE);
});
