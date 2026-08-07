import 'server-only';

import { randomBytes } from 'node:crypto';

import { and, desc, eq, gt, isNull } from 'drizzle-orm';

import { VERIFICATION_RESEND_COOLDOWN_SECONDS, VERIFICATION_TTL_MINUTES } from '@/contracts/limits';
import type { VerificationBandState } from '@/contracts/verify';
import { addMinutes, durationSeconds, nowUtc } from '@/domain/time';

import { db } from '../db/client';
import { emailVerificationTokens, users } from '../db/schema';
import { env } from '../env';
import { ApiError } from '../http/errors';
import { type AuthUser, findUserById } from './auth';

/** 32 bytes of randomness, URL-safe, so the link survives being copied out of the band. */
function newToken(): string {
  return randomBytes(32).toString('base64url');
}

function verifyUrlFor(token: string): string {
  return `/verify?token=${encodeURIComponent(token)}`;
}

/**
 * Whether the bonus is switched on at all. `off` is not a degraded mode: no band, no link in
 * the register response, no entry point to /verify, and invariant 11 stops rejecting — the
 * product behaves exactly as it did before this increment.
 */
export function verificationEnabled(): boolean {
  return env().EMAIL_VERIFICATION === 'dev';
}

/** Invariant 11 (§5). Lives in the service, so no transport can forget to apply it. */
export function assertEmailVerified(actor: AuthUser): void {
  if (!verificationEnabled() || actor.emailVerifiedAt !== null) {
    return;
  }
  throw new ApiError('EMAIL_NOT_VERIFIED', 'Confirm your email address before booking.');
}

/** The newest link for this reader that is neither expired nor already followed. */
async function liveToken(userId: string) {
  const [found] = await db()
    .select({ token: emailVerificationTokens.token, createdAt: emailVerificationTokens.createdAt })
    .from(emailVerificationTokens)
    .where(
      and(
        eq(emailVerificationTokens.userId, userId),
        isNull(emailVerificationTokens.consumedAt),
        gt(emailVerificationTokens.expiresAt, nowUtc()),
      ),
    )
    .orderBy(desc(emailVerificationTokens.createdAt))
    .limit(1);
  return found;
}

async function issueToken(userId: string, requested = false): Promise<string> {
  const token = newToken();
  await db()
    .insert(emailVerificationTokens)
    .values({
      token,
      userId,
      requested,
      expiresAt: addMinutes(nowUtc(), VERIFICATION_TTL_MINUTES),
    });
  return token;
}

/**
 * The link the band renders, and the `verifyUrl` the register response carries.
 *
 * A live link is reused rather than replaced, so reading four screens does not leave four
 * tokens behind; one is issued only when the reader has none, which for an unconfirmed
 * account is at most once an hour. That is also why the token is stored as issued: a digest
 * could not be turned back into the URL the band has to show.
 */
export async function verificationLinkFor(user: AuthUser): Promise<string | null> {
  if (!verificationEnabled() || user.emailVerifiedAt !== null) {
    return null;
  }
  const existing = await liveToken(user.id);
  return verifyUrlFor(existing?.token ?? (await issueToken(user.id)));
}

/** What the band needs, or null when there is nothing for it to say. */
export async function verificationBandState(user: AuthUser): Promise<VerificationBandState | null> {
  const verifyUrl = await verificationLinkFor(user);
  return verifyUrl === null ? null : { email: user.email, verifyUrl };
}

/**
 * Reads a link without spending it, so /verify can render the address the token stands for
 * and put the confirmation behind a button. Nothing auto-submits on that screen: a link
 * prefetch must not be able to consume a token.
 */
export async function pendingVerification(token: string): Promise<{ email: string } | null> {
  const [found] = await db()
    .select({ email: users.email })
    .from(emailVerificationTokens)
    .innerJoin(users, eq(users.id, emailVerificationTokens.userId))
    .where(
      and(
        eq(emailVerificationTokens.token, token),
        isNull(emailVerificationTokens.consumedAt),
        gt(emailVerificationTokens.expiresAt, nowUtc()),
      ),
    )
    .limit(1);
  return found ?? null;
}

/**
 * Follows a link. The UPDATE carries the whole condition — this token, not yet consumed, not
 * yet expired — so two clicks on the same link race in the database and exactly one of them
 * comes back with a row. Expired, already followed and never issued are one answer on
 * purpose: they are the same thing to the reader, and telling them apart would say whether a
 * token ever existed.
 */
export async function confirmEmail(token: string): Promise<AuthUser> {
  const now = nowUtc();
  const [consumed] = await db()
    .update(emailVerificationTokens)
    .set({ consumedAt: now })
    .where(
      and(
        eq(emailVerificationTokens.token, token),
        isNull(emailVerificationTokens.consumedAt),
        gt(emailVerificationTokens.expiresAt, now),
      ),
    )
    .returning({ userId: emailVerificationTokens.userId });

  if (consumed === undefined) {
    throw new ApiError('VERIFICATION_INVALID', 'That confirmation link is no longer valid.');
  }

  // `IS NULL` in the WHERE, not a plain assignment: two links followed from two tabs must
  // not move the date the account was first confirmed on.
  const [updated] = await db()
    .update(users)
    .set({ emailVerifiedAt: now, updatedAt: now })
    .where(and(eq(users.id, consumed.userId), isNull(users.emailVerifiedAt)))
    .returning({
      id: users.id,
      name: users.name,
      email: users.email,
      emailVerifiedAt: users.emailVerifiedAt,
    });

  if (updated !== undefined) {
    return updated;
  }

  // The account was already confirmed — a second link followed after the first. Nothing to
  // write, and nothing wrong either.
  const existing = await findUserById(consumed.userId);
  if (existing === null) {
    throw new ApiError('VERIFICATION_INVALID', 'That confirmation link is no longer valid.');
  }
  return existing;
}

export interface ResendOutcome {
  readonly verifyUrl: string;
  /** Seconds until the reader may ask again; the client never guesses this. */
  readonly retryAfterSeconds: number;
}

/**
 * Issues a fresh link, at most one per minute per account. The limit is measured from the
 * newest link the reader asked for rather than kept in memory, so it survives a restart and
 * cannot be reset by opening a second tab. Links the product issued by itself — at
 * registration, or when the band found nothing live — do not spend the reader's minute.
 */
export async function resendVerification(actor: AuthUser): Promise<ResendOutcome> {
  if (!verificationEnabled() || actor.emailVerifiedAt !== null) {
    throw new ApiError('VERIFICATION_INVALID', 'That address is already confirmed.');
  }

  const now = nowUtc();
  const [newest] = await db()
    .select({ createdAt: emailVerificationTokens.createdAt })
    .from(emailVerificationTokens)
    .where(
      and(
        eq(emailVerificationTokens.userId, actor.id),
        eq(emailVerificationTokens.requested, true),
      ),
    )
    .orderBy(desc(emailVerificationTokens.createdAt))
    .limit(1);

  if (newest !== undefined) {
    const elapsed = durationSeconds(newest.createdAt, now);
    const remaining = Math.ceil(VERIFICATION_RESEND_COOLDOWN_SECONDS - elapsed);
    if (remaining > 0) {
      throw new ApiError(
        'TOO_MANY_REQUESTS',
        `Wait ${remaining}s before asking for another link.`,
        undefined,
        remaining,
      );
    }
  }

  return {
    verifyUrl: verifyUrlFor(await issueToken(actor.id, true)),
    retryAfterSeconds: VERIFICATION_RESEND_COOLDOWN_SECONDS,
  };
}
