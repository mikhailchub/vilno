import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@/contracts/limits';

/**
 * Length in Unicode code points — not bytes, and not UTF-16 units.
 *
 * The distinction is the reason this project hashes with argon2id and has no bcrypt
 * fallback (§3): bcrypt truncates at 72 **bytes**, which for a cyrillic password means
 * roughly 36 characters, so the "8 to 72 characters" rule would silently become a different
 * rule for half the users.
 */
export function passwordLength(value: string): number {
  return [...value].length;
}

export function isValidPassword(value: string): boolean {
  const length = passwordLength(value);
  return length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH;
}
