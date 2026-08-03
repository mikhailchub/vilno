import { describe, expect, it } from 'vitest';

import { isValidPassword, passwordLength } from '@/domain/password';
import { hashPassword, verifyPassword } from '@/server/password';

const repeat = (character: string, count: number): string => character.repeat(count);

// 72 cyrillic characters: 72 by the rule we implement, 144 bytes in UTF-8. A bcrypt-shaped
// implementation would cut this password in half and still call it valid.
const CYRILLIC_72 = repeat('я', 72);

describe('passwordLength', () => {
  it('counts characters, not bytes', () => {
    expect(passwordLength(CYRILLIC_72)).toBe(72);
    expect(Buffer.byteLength(CYRILLIC_72, 'utf8')).toBe(144);
  });

  it('counts an astral character once, not as two utf-16 units', () => {
    expect(passwordLength('😀')).toBe(1);
    expect('😀'.length).toBe(2);
  });
});

describe('isValidPassword', () => {
  it('rejects 7 characters and accepts 8', () => {
    expect(isValidPassword(repeat('a', 7))).toBe(false);
    expect(isValidPassword(repeat('a', 8))).toBe(true);
  });

  it('accepts 72 characters and rejects 73', () => {
    expect(isValidPassword(repeat('a', 72))).toBe(true);
    expect(isValidPassword(repeat('a', 73))).toBe(false);
  });

  it('accepts 72 cyrillic characters', () => {
    expect(isValidPassword(CYRILLIC_72)).toBe(true);
  });

  it('rejects the empty string', () => {
    expect(isValidPassword('')).toBe(false);
  });
});

describe('hashPassword', () => {
  it('produces an argon2id digest', async () => {
    const digest = await hashPassword('correct horse battery');
    expect(digest.startsWith('$argon2id$')).toBe(true);
  });

  it('salts: the same password hashes differently every time', async () => {
    const [first, second] = await Promise.all([
      hashPassword('same input'),
      hashPassword('same input'),
    ]);
    expect(first).not.toBe(second);
  });

  it('round-trips a 72 character cyrillic password in full', async () => {
    const digest = await hashPassword(CYRILLIC_72);
    expect(await verifyPassword(digest, CYRILLIC_72)).toBe(true);
    // The truncation a 72-byte hasher would apply, spelled out: half the password.
    expect(await verifyPassword(digest, repeat('я', 36))).toBe(false);
  });

  it('rejects a wrong password', async () => {
    const digest = await hashPassword('correct horse battery');
    expect(await verifyPassword(digest, 'correct horse batterz')).toBe(false);
  });

  it('answers false for a malformed digest instead of throwing', async () => {
    expect(await verifyPassword('not-a-digest', 'anything')).toBe(false);
  });
});
