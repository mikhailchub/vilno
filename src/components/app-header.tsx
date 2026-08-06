import Link from 'next/link';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { SignOutButton } from '@/components/sign-out-button';
import type { Locale } from '@/domain/time';
import { getDictionary } from '@/i18n';

export type Destination = 'schedule' | 'my-bookings';

/**
 * Band one: the application, identical on every authenticated screen (§9.2, "Header · two
 * bands"). Wordmark, the two destinations the product has as tabs, then locale and who is
 * signed in. Band two — the room, the week, the view — belongs to the page and is rendered
 * there, so nothing about which week is being read can reach this row.
 *
 * Under 640px the row survives by shedding rather than wrapping: the wordmark goes, the
 * second tab shortens to its own noun, and the name truncates. The tab's accessible name is
 * the full one at both widths, so what a screen reader hears does not depend on the viewport.
 */
export function AppHeader({
  locale,
  userName,
  active,
  scheduleHref = '/dashboard',
}: {
  locale: Locale;
  userName: string;
  active: Destination;
  scheduleHref?: string;
}) {
  const dict = getDictionary(locale).common;
  const tabClass = (destination: Destination) =>
    `tab${destination === active ? ' tab--active' : ''}`;

  return (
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
        <div className="account">
          <span className="account__name">{userName}</span>
          <SignOutButton label={dict.signOut} pendingLabel={dict.signingOut} />
        </div>
      </div>
    </header>
  );
}
