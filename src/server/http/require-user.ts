import 'server-only';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import type { AuthUser } from '../services/auth';
import { currentUser } from '../session';
import { ApiError } from './errors';

/**
 * The API half of "auth by default" (§8): everything except register, login, verify and
 * health goes through here. Services never read the session themselves — they take the
 * actor as an argument — so this is the only place a request turns into a person.
 */
export async function requireUser(): Promise<AuthUser> {
  const user = await currentUser();
  if (user === null) {
    throw new ApiError('UNAUTHENTICATED', 'Sign in to continue.');
  }
  return user;
}

/**
 * The page half, used once in the (app) layout. Same session read, different answer: a
 * browser asking for a page gets the login screen, not a JSON envelope.
 *
 * `Next-Url` is only present on client-side navigations, so a deep link opened cold
 * redirects to a bare /login. That is the shape of the App Router: a layout is not told
 * which page it wraps, and the alternative — a middleware stamping the path onto a header —
 * would be a second authentication path, which §8 rules out for one guard's convenience.
 */
export async function requirePageUser(): Promise<AuthUser> {
  const user = await currentUser();
  if (user !== null) {
    return user;
  }
  const from = (await headers()).get('next-url');
  redirect(
    from === null || !from.startsWith('/') ? '/login' : `/login?next=${encodeURIComponent(from)}`,
  );
}
