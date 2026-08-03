import 'server-only';

import { ApiError } from './errors';

/** Methods that change nothing, so a cross-site read of them is not an attack. */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * The second layer under SameSite=Lax, which already stops cross-site forms and fetches.
 *
 * A missing `Origin` passes (§8.1). Browsers always send it on a non-GET, so its absence
 * means a client that has no site to be cross to — curl, or our own API tests — and letting
 * those through weakens nothing: the attack this stops needs a browser to carry the cookie.
 *
 * The comparison is against the request's own `Host`. `X-Forwarded-Host` is deliberately not
 * consulted: nothing on the documented path terminates in front of the app, so the header
 * would only ever arrive from whoever is being checked.
 */
export function isAllowedOrigin(origin: string | null, host: string | null): boolean {
  if (origin === null) {
    return true;
  }
  if (host === null || host === '') {
    return false;
  }
  try {
    // Throws for the literal "null" a sandboxed iframe sends, which is the answer we want.
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function assertSameOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) {
    return;
  }
  const origin = request.headers.get('origin');
  if (!isAllowedOrigin(origin, request.headers.get('host'))) {
    throw new ApiError('FORBIDDEN', 'This request came from another site.');
  }
}
