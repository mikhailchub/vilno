import { describe, expect, it } from 'vitest';

import { normalizeEmail } from '@/domain/email';

describe('normalizeEmail', () => {
  it('trims surrounding whitespace and lower-cases', () => {
    expect(normalizeEmail('  Ivan@X.com  ')).toBe('ivan@x.com');
  });

  it('leaves an already normalised address untouched', () => {
    expect(normalizeEmail('ivan@x.com')).toBe('ivan@x.com');
  });

  it('keeps dots and plus tags, which are part of the address', () => {
    expect(normalizeEmail('Ivan.Petrenko+booking@X.com')).toBe('ivan.petrenko+booking@x.com');
  });

  it('lower-cases non-ascii local parts too', () => {
    expect(normalizeEmail('Іван@Пошта.укр')).toBe('іван@пошта.укр');
  });

  it('produces the form the users_email_norm CHECK accepts', () => {
    const normalised = normalizeEmail(' Mixed.Case@Example.COM ');
    expect(normalised).toBe(normalised.trim().toLowerCase());
  });
});
