import Link from 'next/link';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { NotificationBell } from '@/components/notifications/bell';
import { SignOutButton } from '@/components/sign-out-button';
import { VerificationBand } from '@/components/verify/band';
import type { NotificationPanelState } from '@/contracts/notifications';
import type { VerificationBandState } from '@/contracts/verify';
import { OFFICE_TZ, type Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';
import { initialsOf } from '@/lib/initials';

export type Destination = 'schedule' | 'my-bookings';

/**
 * Band one: the application, identical on every authenticated screen (§9.2, "Header · two
 * bands"). Wordmark, the two destinations the product has as tabs, then locale and who is
 * signed in. Band two — the room, the week, the view — belongs to the page and is rendered
 * there, so nothing about which week is being read can reach this row.
 *
 * Under 640px the row survives by shedding rather than wrapping: the wordmark goes, the
 * second tab shortens to its own noun, and the name gives way to its initials. The tab's
 * accessible name is the full one at both widths, so what a screen reader hears does not
 * depend on the viewport.
 *
 * The verification band is rendered here rather than by a page, because "directly under band
 * one, on every authenticated screen" is a fact about band one; a page passes the state it
 * read and does not decide where the band goes. The bell is here for the same reason, and
 * both of its props are required: "on every authenticated screen" is then something the
 * compiler holds a page to rather than something a review has to notice.
 */
export function AppHeader({
  locale,
  userName,
  active,
  notifications,
  userTimeZone,
  scheduleHref = '/dashboard',
  verification = null,
}: {
  locale: Locale;
  userName: string;
  active: Destination;
  notifications: NotificationPanelState;
  /** `null` while the reader's zone is still being resolved (§6.4, path C). */
  userTimeZone: string | null;
  scheduleHref?: string;
  verification?: VerificationBandState | null;
}) {
  const dict = getDictionary(locale).common;
  const tabClass = (destination: Destination) =>
    `tab${destination === active ? ' tab--active' : ''}`;

  return (
    <>
      <header className="app-band">
        {/* Nothing here prefetches: both destinations are `force-dynamic`, so a prefetch would
          run the week's query on the server for a page nobody has asked for — and on the
          schedule it would be a second request for the page already on screen. */}
        <div className="app-band__identity">
          <Link className="wordmark app-band__wordmark" href={scheduleHref} prefetch={false}>
            Vilno
          </Link>
          <nav className="tabs" aria-label={dict.navigation}>
            <Link
              className={tabClass('schedule')}
              href={scheduleHref}
              prefetch={false}
              aria-current={active === 'schedule' ? 'page' : undefined}
            >
              {dict.schedule}
            </Link>
            <Link
              className={tabClass('my-bookings')}
              href="/my-bookings"
              prefetch={false}
              aria-label={dict.myBookings}
              aria-current={active === 'my-bookings' ? 'page' : undefined}
            >
              <span className="tab__long">{dict.myBookings}</span>
              <span className="tab__short" aria-hidden="true">
                {dict.myBookingsShort}
              </span>
            </Link>
          </nav>
        </div>

        <div className="app-band__account">
          <LocaleSwitcher locale={locale} />
          {/* On the very first visit the zone is still unknown and the page is a skeleton
              anyway; office time is what the panel would say for the one render before the
              bootstrap refresh, and the server and the browser agree on it. */}
          <NotificationBell
            state={notifications}
            userTimeZone={userTimeZone ?? OFFICE_TZ}
            locale={locale}
          />
          <div className="account">
            {/* One fill for everyone: colouring the circle per user would put six unsanctioned
              colours in the header and imply a distinction the product does not make. The
              name beside it is the accessible one — under 640px it is clipped rather than
              removed, so the circle is all that shows and the name is still announced. */}
            <span className="account__mark" aria-hidden="true">
              {initialsOf(userName)}
            </span>
            <span className="account__name">{userName}</span>
            <SignOutButton label={dict.signOut} pendingLabel={dict.signingOut} />
          </div>
        </div>
      </header>
      {verification === null ? null : <VerificationBand state={verification} locale={locale} />}
    </>
  );
}
