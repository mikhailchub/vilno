'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

import { requestEmailConfirmation, requestVerificationResend } from './request';

/** Where a confirmed reader is put down: the grid, with the band already gone. */
const AFTER_CONFIRM = '/dashboard?verified=1';

/**
 * The button is the only affordance on the card, and it is the one that spends the token.
 * A refused link is not an error message on this screen — the server re-decides and the card
 * becomes the expired one, which is the screen that has the way forward on it.
 */
export function ConfirmPanel({ token, locale }: { token: string; locale: Locale }) {
  const dict = getDictionary(locale).verify;
  const errors = getDictionary(locale).errors;
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setPending(true);
    setError(null);
    const outcome = await requestEmailConfirmation(token);

    // No setPending(false) on the way out: the page is navigating, and a button that comes
    // back to life first is a button that can fire twice.
    if (outcome.ok) {
      window.location.assign(AFTER_CONFIRM);
      return;
    }

    setPending(false);
    if (outcome.reason === 'invalid') {
      router.refresh();
      return;
    }
    setError(outcome.reason === 'unreachable' ? dict.band.unreachable : errors.INTERNAL_ERROR);
  };

  return (
    <>
      {error === null ? null : (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="verify-panel__action"
        type="button"
        onClick={() => void confirm()}
        disabled={pending}
      >
        {pending ? dict.confirming : dict.confirm}
      </button>
    </>
  );
}

/**
 * The expired card's primary, for a reader who still has a session. It asks for a new link
 * and then goes where that link is shown, so "ask for another" ends on a screen with another
 * one on it rather than on a screen saying it sent one.
 */
export function SendNewLinkButton({ locale }: { locale: Locale }) {
  const dict = getDictionary(locale).verify;
  const errors = getDictionary(locale).errors;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setPending(true);
    setError(null);
    const outcome = await requestVerificationResend();

    if (outcome.ok) {
      window.location.assign('/dashboard');
      return;
    }

    setPending(false);
    setError(
      outcome.reason === 'cooldown'
        ? dict.band.tooSoon
        : outcome.reason === 'unreachable'
          ? dict.band.unreachable
          : errors.INTERNAL_ERROR,
    );
  };

  return (
    <>
      {error === null ? null : (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="verify-panel__action"
        type="button"
        onClick={() => void send()}
        disabled={pending}
      >
        {pending ? dict.confirming : dict.sendNewLink}
      </button>
    </>
  );
}
