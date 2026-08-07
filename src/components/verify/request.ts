'use client';

import { errorEnvelopeSchema } from '@/contracts/error-codes';

// The two confirmation mutations the browser makes, in one place: the band, the create
// dialog and /verify all reach them from here rather than each keeping a copy of the fetch
// and its error handling.

export type ResendOutcome =
  | { ok: true; retryAfterSeconds: number }
  | { ok: false; reason: 'cooldown'; retryAfterSeconds: number | null }
  | { ok: false; reason: 'refused' }
  | { ok: false; reason: 'unreachable' };

/**
 * The remaining wait comes from the `Retry-After` header of the refusal, never from a timer
 * the browser started: two tabs, a reload, or a clock that drifted would each answer with a
 * different number, and only the server's is the limit that is actually being applied.
 */
function retryAfterOf(response: Response): number | null {
  const header = response.headers.get('Retry-After');
  if (header === null) return null;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : null;
}

export async function requestVerificationResend(): Promise<ResendOutcome> {
  let response: Response;
  try {
    response = await fetch('/api/auth/verify/resend', { method: 'POST' });
  } catch {
    return { ok: false, reason: 'unreachable' };
  }

  if (response.status === 429) {
    return { ok: false, reason: 'cooldown', retryAfterSeconds: retryAfterOf(response) };
  }

  if (!response.ok) {
    return { ok: false, reason: 'refused' };
  }

  const body: unknown = await response.json().catch(() => null);
  const seconds = (body as { retryAfterSeconds?: unknown } | null)?.retryAfterSeconds;
  return { ok: true, retryAfterSeconds: typeof seconds === 'number' ? seconds : 0 };
}

export type ConfirmOutcome =
  | { ok: true }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'error' }
  | { ok: false; reason: 'unreachable' };

/**
 * The token travels in the body rather than in the URL of the request: a link prefetch must
 * not be able to spend a confirmation, and a GET is the one thing a browser will fetch on
 * its own initiative.
 */
export async function requestEmailConfirmation(token: string): Promise<ConfirmOutcome> {
  let response: Response;
  try {
    response = await fetch('/api/auth/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
  } catch {
    return { ok: false, reason: 'unreachable' };
  }

  if (response.ok) {
    return { ok: true };
  }

  // A spent link and a server fault are different sentences: one sends the reader to the
  // expired card with a way forward, the other says the failure was ours.
  const parsed = errorEnvelopeSchema.safeParse(await response.json().catch(() => null));
  return parsed.success && parsed.data.error.code === 'VERIFICATION_INVALID'
    ? { ok: false, reason: 'invalid' }
    : { ok: false, reason: 'error' };
}
