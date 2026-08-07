import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { ConfirmPanel, SendNewLinkButton } from '@/components/verify/confirm-panel';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';
import { resolveLocale } from '@/server/locale';
import { pendingVerification, verificationEnabled } from '@/server/services/verification';
import { currentUser } from '@/server/session';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type VerifyPageProps = {
  searchParams: Promise<{ token?: string | string[] }>;
};

/**
 * Expired, already followed and never issued are one card on purpose: they are the same
 * thing to the reader, and the answer to all three is another link.
 */
function ExpiredCard({ locale, signedIn }: { locale: Locale; signedIn: boolean }) {
  const dict = getDictionary(locale).verify;
  return (
    <div className="verify-panel">
      <p className="eyebrow">{dict.eyebrow}</p>
      <h1>{dict.expiredTitle}</h1>
      <p className="verify-panel__lede">{dict.expiredLede}</p>
      {/* Asking for another link needs a session, so a signed-out reader is offered the one
          thing that gets them one. */}
      {signedIn ? (
        <SendNewLinkButton locale={locale} />
      ) : (
        <Link className="verify-panel__action" href="/login">
          {dict.signIn}
        </Link>
      )}
    </div>
  );
}

/**
 * Three states, all decided on the server from the token itself (§9.3): a link that still
 * works, the same link once it has been followed or has aged out, and no screen at all when
 * the bonus is switched off.
 *
 * The seeded accounts are confirmed already, so the login path documented in the README
 * never reaches this screen; a reader only arrives here from the band.
 */
export default async function VerifyPage({ searchParams }: VerifyPageProps) {
  if (!verificationEnabled()) {
    notFound();
  }

  const locale = await resolveLocale();
  const dict = getDictionary(locale).verify;
  const actor = await currentUser();

  // Nothing to confirm: the account already is. A link followed twice, or a bookmark. Back
  // to the grid with no toast — nothing happened this time.
  if (actor !== null && actor.emailVerifiedAt !== null) {
    redirect('/dashboard');
  }

  const raw = (await searchParams).token;
  if (typeof raw !== 'string' || raw === '') {
    return <ExpiredCard locale={locale} signedIn={actor !== null} />;
  }

  const pending = await pendingVerification(raw);
  if (pending === null) {
    return <ExpiredCard locale={locale} signedIn={actor !== null} />;
  }

  return (
    <div className="verify-panel">
      <p className="eyebrow">{dict.eyebrow}</p>
      <h1>{dict.confirmTitle}</h1>
      <p className="verify-panel__lede">
        {dict.confirmLedeBefore} <span className="tabular">{pending.email}</span>{' '}
        {dict.confirmLedeAfter}
      </p>
      {/* Nothing auto-submits: a prefetch of this URL must not spend the token. */}
      <ConfirmPanel token={raw} locale={locale} />
    </div>
  );
}
