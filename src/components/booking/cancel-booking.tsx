'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import type { CancelScope } from '@/contracts/booking';
import { errorEnvelopeSchema, type ErrorCode } from '@/contracts/error-codes';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

/** Everything the dialog needs to show, resolved by the caller before it opens (§6.1). */
export interface CancelTarget {
  readonly id: string;
  readonly title: string;
  readonly roomName: string;
  readonly dayLabel: string;
  readonly userStart: string;
  readonly userEnd: string;
  readonly userTimeZone: string;
  readonly officeStart: string;
  readonly officeEnd: string;
  /**
   * Occurrences of the same weekly series that are still ahead of this one, counted on the
   * server. Zero for an ordinary booking and for the last occurrence of a series alike:
   * both mean there is nothing to choose between, and the scope block is not rendered.
   */
  readonly seriesFollowing: number;
}

export type CancelOutcome =
  | { ok: true }
  | { ok: false; reason: 'unreachable' }
  | { ok: false; reason: 'refused'; code: ErrorCode };

/**
 * The one place a cancellation is sent: the schedule grid and /my-bookings both call this
 * rather than each owning a copy of the fetch and its error handling.
 *
 * A server that refuses and a server that cannot be reached are different answers, and the
 * caller has to tell them apart: "something went wrong on our side" is a sentence about a
 * server that answered. An unreachable one is also the only case where `fetch` rejects, so
 * without this catch the rejection escapes the caller's `await` and the dialog stays on
 * "Cancelling…" with both buttons disabled — no error, no retry, no way out but a reload.
 */
export async function requestCancelBooking(
  id: string,
  scope: CancelScope = 'occurrence',
): Promise<CancelOutcome> {
  let response: Response;
  try {
    response = await fetch(`/api/bookings/${id}?scope=${scope}`, { method: 'DELETE' });
  } catch {
    return { ok: false, reason: 'unreachable' };
  }

  if (response.status === 204) {
    return { ok: true };
  }

  const parsed = errorEnvelopeSchema.safeParse(await response.json().catch(() => null));
  return {
    ok: false,
    reason: 'refused',
    code: parsed.success ? parsed.data.error.code : 'INTERNAL_ERROR',
  };
}

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), a[href]';

/**
 * Details plus one explicit destructive action (§9.3, "Діалог скасування"): opening the
 * dialog is the first step of confirmation, the labelled danger button the second. No nested
 * confirm step — a modal a user had to deliberately open is confirmation enough for an action
 * that only ever affects their own booking.
 */
export function CancelBookingDialog({
  target,
  pending,
  error,
  locale,
  onConfirm,
  onClose,
}: {
  target: CancelTarget;
  pending: boolean;
  error: string | null;
  locale: Locale;
  onConfirm: (scope: CancelScope) => void;
  onClose: () => void;
}) {
  const dict = getDictionary(locale).booking;
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  // The narrower, reversible act is the default: the reader clicked one booking.
  const [scope, setScope] = useState<CancelScope>('occurrence');

  useEffect(() => {
    const opener = document.activeElement;
    cancelButtonRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  const keepFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      if (!pending) onClose();
      return;
    }
    if (event.key !== 'Tab' || dialogRef.current === null) return;

    const stops = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
    if (edge === undefined || document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  };

  return (
    <div className="dialog-backdrop" onKeyDown={keepFocus}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        ref={dialogRef}
      >
        <h2 id={headingId}>{dict.cancelDialogTitle}</h2>
        <p className="dialog__room">
          {dict.room}: <strong>{target.roomName}</strong>
        </p>

        <dl className="cancel-details">
          <div>
            <dt>{dict.title}</dt>
            <dd>{target.title}</dd>
          </div>
          <div>
            <dt>{dict.day}</dt>
            <dd>{target.dayLabel}</dd>
          </div>
          <div>
            <dt>{dict.yourTime}</dt>
            <dd className="tabular">
              {target.userStart}–{target.userEnd} ({target.userTimeZone})
            </dd>
          </div>
          <div>
            <dt>{dict.officeTime}</dt>
            <dd className="tabular">
              {target.officeStart}–{target.officeEnd}
            </dd>
          </div>
        </dl>

        {/* Only when there is something to choose between: an ordinary booking and the last
            occurrence of a series both have nothing after them, and a radio group with one
            real answer is a question that should not have been asked. No sentence about
            past occurrences either — the count in the label already means "still ahead". */}
        {target.seriesFollowing > 0 ? (
          <div className="cancel-scope" role="radiogroup" aria-label={dict.cancelScope}>
            <label className="cancel-scope__option">
              <input
                type="radio"
                name={`${headingId}-scope`}
                checked={scope === 'occurrence'}
                onChange={() => setScope('occurrence')}
                disabled={pending}
              />
              {dict.cancelScopeOne}
            </label>
            <label className="cancel-scope__option">
              <input
                type="radio"
                name={`${headingId}-scope`}
                checked={scope === 'series'}
                onChange={() => setScope('series')}
                disabled={pending}
              />
              {dict.cancelScopeSeries(target.seriesFollowing)}
            </label>
          </div>
        ) : null}

        <p className="cancel-warning">{dict.cancelWarning}</p>

        {error === null ? null : (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="dialog-actions">
          <button className="ghost-button" type="button" onClick={onClose} disabled={pending}>
            {dict.keepBooking}
          </button>
          <button
            className="danger-button"
            type="button"
            onClick={() => onConfirm(scope)}
            disabled={pending}
            ref={cancelButtonRef}
          >
            {pending
              ? dict.cancelling
              : scope === 'series'
                ? dict.cancelSeries(target.seriesFollowing + 1)
                : dict.cancelBooking}
          </button>
        </div>
      </div>
    </div>
  );
}
