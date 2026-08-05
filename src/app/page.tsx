import Link from 'next/link';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { getDictionary } from '@/i18n';
import { resolveLocale } from '@/server/locale';

export default async function HomePage() {
  const locale = await resolveLocale();
  const dict = getDictionary(locale);
  return (
    <main className="home-shell">
      <div className="locale-switcher-dock">
        <LocaleSwitcher locale={locale} />
      </div>
      <p className="eyebrow">{dict.home.eyebrow}</p>
      <h1>Vilno</h1>
      <p>{dict.home.tagline}</p>
      <div className="home-actions">
        <Link className="primary-link" href="/register">
          {dict.home.createAccount}
        </Link>
        <Link href="/login">{dict.home.signIn}</Link>
      </div>
    </main>
  );
}
