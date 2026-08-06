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

// Band one keeps its row under 640px, and "Українська" is most of a phone's width on its
// own. Both forms are rendered and CSS picks one; the accessible name stays the endonym at
// every width, so nobody is offered a two-letter code as the only thing they can read.
const CODES: Record<Locale, string> = { en: 'EN', uk: 'UA' };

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
          aria-label={ENDONYMS[candidate]}
          aria-pressed={candidate === locale}
        >
          <span className="locale-switcher__long">{ENDONYMS[candidate]}</span>
          <span className="locale-switcher__short" aria-hidden="true">
            {CODES[candidate]}
          </span>
        </button>
      ))}
    </div>
  );
}
