import 'server-only';

import { eq } from 'drizzle-orm';

import type { LoginBody, PublicUser, RegisterBody } from '@/contracts/auth';

import { db } from '../db/client';
import { users } from '../db/schema';
import { ApiError } from '../http/errors';
import { hashPassword, verifyPassword } from '../password';

/** The user as the rest of the server sees it: the row without its password hash. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: Date | null;
}

const publicColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  emailVerifiedAt: users.emailVerifiedAt,
};

export function toPublicUser(user: AuthUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt === null ? null : user.emailVerifiedAt.toISOString(),
  };
}

/**
 * A real argon2id digest of a string nobody knows, used only to spend the same time on a
 * login for an address that does not exist as on one that does. Without it, the response
 * time alone answers "is this person registered here?".
 */
const ABSENT_USER_DIGEST =
  '$argon2id$v=19$m=19456,t=2,p=1$lwjie9U6O9M7ZP09QiQpvQ$4yQiSPwtrZlACV9evkaOjKLj0FKWMP1uOM6RCF8dWAY';

/**
 * Creates the account. The duplicate address is decided by the unique index, not by a
 * preceding SELECT: two simultaneous registrations of the same address would both pass a
 * check-then-insert, and exactly one survives ON CONFLICT DO NOTHING.
 */
export async function register(input: RegisterBody): Promise<AuthUser> {
  const passwordHash = await hashPassword(input.password);

  const [created] = await db()
    .insert(users)
    .values({ name: input.name, email: input.email, passwordHash })
    .onConflictDoNothing({ target: users.email })
    .returning(publicColumns);

  if (created === undefined) {
    throw new ApiError('EMAIL_TAKEN', 'That email address is already registered.', {
      email: 'is already registered',
    });
  }
  return created;
}

/**
 * Both failures — no such address, wrong password — answer with the same code on purpose:
 * telling them apart turns the login form into a list of who has an account here.
 */
export async function login(input: LoginBody): Promise<AuthUser> {
  const [found] = await db().select().from(users).where(eq(users.email, input.email)).limit(1);

  const digest = found?.passwordHash ?? ABSENT_USER_DIGEST;
  const correct = await verifyPassword(digest, input.password);

  if (found === undefined || !correct) {
    throw new ApiError('INVALID_CREDENTIALS', 'That email or password is not right.');
  }

  return {
    id: found.id,
    name: found.name,
    email: found.email,
    emailVerifiedAt: found.emailVerifiedAt,
  };
}

/** Resolves the subject of a session token; null when the account is gone. */
export async function findUserById(id: string): Promise<AuthUser | null> {
  const [found] = await db().select(publicColumns).from(users).where(eq(users.id, id)).limit(1);
  return found ?? null;
}
