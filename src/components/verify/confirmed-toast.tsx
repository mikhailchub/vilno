'use client';

import { useEffect, useRef } from 'react';

import { useToasts } from '@/components/ui/toast';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

/**
 * The toast for a mutation that finished on another screen. Confirming happens on /verify and
 * ends in a navigation, so the sentence has to survive the trip; `?verified=1` carries it and
 * this drops it again, because a reload should not repeat the news.
 *
 * `history.replaceState` rather than `router.replace`: the parameter has done its work, and
 * re-rendering the whole page to erase it would cost a second render of the week's grid.
 */
export function ConfirmedToast({ locale }: { locale: Locale }) {
  const { push } = useToasts();
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    push('success', getDictionary(locale).verify.confirmed);

    const url = new URL(window.location.href);
    url.searchParams.delete('verified');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  }, [locale, push]);

  return null;
}
