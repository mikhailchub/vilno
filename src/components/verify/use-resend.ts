'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition } from 'react';

import { useToasts } from '@/components/ui/toast';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

import { requestVerificationResend } from './request';

/**
 * Asking for another link, with the wait that follows it. Shared by the band and by the line
 * inside the create dialog, so the two cannot disagree about how long a reader has to wait or
 * about what they are told when they ask too soon.
 *
 * The countdown is client state seeded from the server's answer and nothing else: a reload
 * before it expires brings the button back, and a 429 puts the countdown back with the
 * server's own remaining seconds. Where the server sends no number, the button simply
 * returns — guessing one would be the client inventing the limit.
 */
export function useResendVerification(locale: Locale): {
  remaining: number | null;
  pending: boolean;
  resend: () => void;
} {
  const dict = getDictionary(locale).verify.band;
  const failure = getDictionary(locale).errors.INTERNAL_ERROR;
  const { push } = useToasts();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [remaining, setRemaining] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (remaining === null) return;
    if (remaining <= 0) {
      setRemaining(null);
      return;
    }
    const timer = window.setTimeout(() => setRemaining((left) => (left ?? 1) - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  const resend = useCallback(() => {
    if (pending) return;
    setPending(true);
    void requestVerificationResend()
      .then((outcome) => {
        if (outcome.ok) {
          setRemaining(outcome.retryAfterSeconds > 0 ? outcome.retryAfterSeconds : null);
          push('success', dict.resent);
          // The band is server-rendered, and the toast has just claimed the new link is in
          // it; re-rendering the screen is what makes that true (§2.2).
          startTransition(() => router.refresh());
          return;
        }
        if (outcome.reason === 'cooldown') {
          setRemaining(outcome.retryAfterSeconds);
          push('warning', dict.tooSoon);
          return;
        }
        push('danger', outcome.reason === 'unreachable' ? dict.unreachable : failure);
      })
      .finally(() => setPending(false));
  }, [dict, failure, pending, push, router]);

  return { remaining, pending, resend };
}
