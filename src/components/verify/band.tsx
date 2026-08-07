'use client';

import { Icon } from '@/components/ui/icon';
import type { VerificationBandState } from '@/contracts/verify';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

import { useResendVerification } from './use-resend';

/**
 * The one warning-coloured surface in the product (§9.2, canon part three). An unconfirmed
 * reader keeps the whole schedule and loses exactly one verb, so exactly one thing on screen
 * says so — between the two header bands, on every authenticated screen, and gone the moment
 * the address is confirmed. Nothing is reserved where it was.
 *
 * The link is a real link to /verify?token=…, not a copy of one written to a log: §14 asks
 * for a confirmation path that is one click away, and a log file is not a click.
 */
export function VerificationBand({
  state,
  locale,
}: {
  state: VerificationBandState;
  locale: Locale;
}) {
  const dict = getDictionary(locale).verify.band;
  const { remaining, pending, resend } = useResendVerification(locale);

  return (
    <div className="verify-band">
      {/* Icon, sentence and address are one flex item, so the address truncates beside the
          sentence rather than pushing the two actions onto a third line at 390px. */}
      <span className="verify-band__message">
        <Icon name="alert" size={18} className="verify-band__icon" />
        <span className="verify-band__text">{dict.text}</span>
        <span className="verify-band__address tabular">{state.email}</span>
      </span>
      <a className="verify-band__link" href={state.verifyUrl}>
        {dict.open}
      </a>
      {/* The countdown replaces the button rather than grey it out: a disabled control with
          no reason on it is the defect this product keeps making, and the box is the same
          32px so the row does not reflow when the two swap. */}
      {remaining === null ? (
        <button className="verify-band__resend" type="button" onClick={resend} disabled={pending}>
          {dict.resend}
        </button>
      ) : (
        <span className="verify-band__countdown tabular">{dict.cooldown(remaining)}</span>
      )}
    </div>
  );
}
