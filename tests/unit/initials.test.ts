import { describe, expect, it } from 'vitest';

import { initialsOf } from '@/lib/initials';

// The circle is 28px and never wraps, so the only thing that has to hold is "two letters at
// most, whatever the name looks like" (§9.2, D26).
describe('initialsOf', () => {
  it('takes one letter per word, two at most', () => {
    expect(initialsOf('Olena Kovalenko')).toBe('OK');
  });

  it('takes the first and the last word, never the first two', () => {
    expect(initialsOf('Petro Ivanovych Sydorenko')).toBe('PS');
    expect(initialsOf('Odysseus of Ithaca')).toBe('OI');
  });

  it('gives one letter to a single-word name', () => {
    expect(initialsOf('Odysseus')).toBe('O');
  });

  it('uppercases Cyrillic as Cyrillic, not as a Latin lookalike', () => {
    const mark = initialsOf('Олена Коваленко');
    expect(mark).toBe('ОК');
    expect(mark).not.toBe('OK');
  });

  it('treats a hyphenated surname as one word', () => {
    expect(initialsOf('Ivan Petrenko-Shevchenko')).toBe('IP');
  });

  it('survives padding, repeated spaces and an empty name', () => {
    expect(initialsOf('  eumaeus   the  swineherd ')).toBe('ES');
    expect(initialsOf('')).toBe('');
  });
});
