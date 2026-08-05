import { describe, expect, it } from 'vitest';

import { selectLocale } from '@/server/locale';

describe('selectLocale', () => {
  it('gives a valid cookie priority over Accept-Language', () => {
    expect(selectLocale('uk', 'en-US,en;q=0.9', 'en')).toBe('uk');
  });

  it('reads the primary subtag ranked highest by q when the cookie is absent', () => {
    expect(selectLocale(undefined, 'fr-FR;q=0.9,uk;q=0.8,en;q=0.5', 'en')).toBe('uk');
  });

  it('skips languages the dictionary does not have and keeps ranking by q', () => {
    expect(selectLocale(undefined, 'fr;q=0.9,en;q=0.4,uk;q=0.6', 'en')).toBe('uk');
  });

  it('falls back to the deployment default with no cookie and no matching header', () => {
    expect(selectLocale(undefined, 'fr-FR,de-DE;q=0.8', 'en')).toBe('en');
    expect(selectLocale(undefined, undefined, 'uk')).toBe('uk');
  });

  it('ignores an invalid cookie value and falls through to the header', () => {
    expect(selectLocale('fr', 'uk-UA,en;q=0.5', 'en')).toBe('uk');
  });
});
