import 'server-only';

import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { cache } from 'react';

import { env } from './env';
import { type AuthUser, findUserById } from './services/auth';

export const SESSION_COOKIE = 'session';

/**
 * Seven days, and no sliding refresh: refreshing on every request is three more pieces of
 * semantics (when to renew, what to do with a token renewed in another tab, how to revoke)
 * for a requirement nobody made. After a week, sign in again.
 */
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

function signingKey(): Uint8Array {
  return new TextEncoder().encode(env().SESSION_SECRET);
}

/** The cookie attributes, in one place, so setting and clearing cannot drift apart. */
function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
    // Not NODE_ENV based: the documented docker path is plain http, where a secure cookie
    // would silently drop and leave a reviewer unable to log in (§8.1).
    secure: env().COOKIE_SECURE,
  };
}

export function issueToken(userId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(signingKey());
}

/**
 * The user id a token stands for, or null when it is forged, tampered with or expired —
 * all indistinguishable to the caller, and all answered the same way.
 */
export async function readToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, signingKey(), { algorithms: ['HS256'] });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export async function startSession(userId: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, await issueToken(userId), cookieOptions(SESSION_TTL_SECONDS));
}

export async function endSession(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, '', cookieOptions(0));
}

/**
 * The signed-in user, or null. Wrapped in React.cache so a page that asks in the layout and
 * again in a component reads the cookie and the row once (§2.2). The cache lives for one
 * request, so it cannot go stale.
 */
export const currentUser = cache(async (): Promise<AuthUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token === undefined || token === '') {
    return null;
  }
  const userId = await readToken(token);
  if (userId === null) {
    return null;
  }
  return findUserById(userId);
});
