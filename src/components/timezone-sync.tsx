'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { TIME_ZONE_COOKIE, TIME_ZONE_COOKIE_MAX_AGE_SECONDS } from '@/contracts/timezone';
import { isValidTimeZone, OFFICE_TZ } from '@/domain/time';

type TimezoneSyncProps = {
  resolved: string | null;
};

function currentCookie(): string | undefined {
  const prefix = `${TIME_ZONE_COOKIE}=`;
  return document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

function writeCookie(timeZone: string): void {
  document.cookie =
    `${TIME_ZONE_COOKIE}=${timeZone}; ` +
    `Max-Age=${TIME_ZONE_COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax`;
}

/**
 * Synchronises a server-resolved preference after hydration. With no server preference it
 * discovers the browser zone, writes it and refreshes exactly once so the server can render.
 */
export function TimezoneSync({ resolved }: TimezoneSyncProps) {
  const router = useRouter();
  const refreshed = useRef(false);

  useEffect(() => {
    if (resolved !== null) {
      if (currentCookie() !== resolved) {
        writeCookie(resolved);
      }
      return;
    }

    if (refreshed.current) return;
    refreshed.current = true;
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const browserTimeZone = isValidTimeZone(detected) ? detected : OFFICE_TZ;
    writeCookie(browserTimeZone);
    window.setTimeout(() => router.refresh(), 0);
  }, [resolved, router]);

  return null;
}
