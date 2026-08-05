'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE_SECONDS } from '@/contracts/locale';
import { getDictionary, type Locale } from '@/i18n';

const LOCALES: readonly Locale[] = ['en', 'uk'];

// A language names itself, in itself: a Ukrainian speaker hunting for "Українська" should
// not first have to read English, and the reverse. These stay put across a locale switch,
// so they live here rather than in the dictionary either locale would otherwise translate.
const ENDONYMS: Record<Locale, string> = { en: 'English', uk: 'Українська' };

function writeCookie(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; Max-Age=${LOCALE_COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax`;
}

export function LocaleSwitcher({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const label = getDictionary(locale).common.language;

  function choose(next: Locale) {
    if (next === locale || pending) return;
    writeCookie(next);
    startTransition(() => router.refresh());
  }

  return (
    <div className="locale-switcher" role="group" aria-label={label}>
      {LOCALES.map((candidate) => (
        <button
          key={candidate}
          type="button"
          className={`locale-switcher__option${candidate === locale ? ' locale-switcher__option--active' : ''}`}
          onClick={() => choose(candidate)}
          disabled={pending}
          aria-pressed={candidate === locale}
        >
          {ENDONYMS[candidate]}
        </button>
      ))}
    </div>
  );
}
