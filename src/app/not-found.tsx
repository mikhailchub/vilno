import Link from 'next/link';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { getDictionary } from '@/i18n';
import { resolveLocale } from '@/server/locale';

/**
 * The one screen the App Router draws without a route of its own — an address that matches
 * nothing, and every `notFound()` the pages throw, a mistyped room id above all.
 *
 * It cannot assume a session, so it wears the shell the landing page wears rather than the
 * app header, and it obeys the rule every other error state in this product obeys: never a
 * blank screen, always a way out (canon, "Feedback and states"). `/dashboard` is that way
 * out for either reader — signed in it lands on a room, signed out it lands on the login
 * screen — so one link serves both without this page having to ask who is reading it.
 */
export default async function NotFound() {
  const locale = await resolveLocale();
  const dict = getDictionary(locale).notFound;
  return (
    <main className="home-shell">
      <div className="locale-switcher-dock">
        <LocaleSwitcher locale={locale} />
      </div>
      <p className="eyebrow">{dict.eyebrow}</p>
      <h1>{dict.title}</h1>
      <p>{dict.detail}</p>
      <div className="home-actions">
        <Link className="primary-link" href="/dashboard">
          {dict.back}
        </Link>
      </div>
    </main>
  );
}
