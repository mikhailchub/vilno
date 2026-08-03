import 'server-only';

import { hash, verify } from '@node-rs/argon2';

// Argon2id with the OWASP low-memory profile: 19 MiB, two passes, one lane. It is the
// cheapest setting OWASP still recommends, which matters here because every request that
// registers or logs in pays for it synchronously.
//
// The algorithm is left at the library default, which is Argon2id — naming it would mean
// importing an ambient `const enum`, and tsconfig runs with isolatedModules. The digest
// prefix is asserted in tests/unit/password.test.ts instead, so the fact is checked by a
// run rather than by a declaration.
const HASH_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export function hashPassword(plain: string): Promise<string> {
  return hash(plain, HASH_OPTIONS);
}

/**
 * Verification reads the parameters out of the digest itself, so stored hashes keep
 * verifying if HASH_OPTIONS is ever raised.
 *
 * A malformed digest is a false, not a throw: it can only come from a corrupted row, and
 * the caller's answer to both is the same INVALID_CREDENTIALS.
 */
export async function verifyPassword(digest: string, plain: string): Promise<boolean> {
  try {
    return await verify(digest, plain);
  } catch {
    return false;
  }
}
