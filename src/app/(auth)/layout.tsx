import Link from 'next/link';
import type { ReactNode } from 'react';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { resolveLocale } from '@/server/locale';

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const locale = await resolveLocale();
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-card__header">
          <Link className="wordmark" href="/">
            Vilno
          </Link>
          <LocaleSwitcher locale={locale} />
        </div>
        {children}
      </section>
    </main>
  );
}
