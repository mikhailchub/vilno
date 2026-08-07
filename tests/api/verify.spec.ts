import { describe, expect, it } from 'vitest';

import type { PublicUser } from '@/contracts/auth';
import type { ErrorEnvelope } from '@/contracts/error-codes';
import { VERIFICATION_RESEND_COOLDOWN_SECONDS } from '@/contracts/limits';
import type { Room } from '@/contracts/rooms';
import {
  addOfficeDays,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  type OfficeDate,
} from '@/domain/time';

import { client, uniqueEmail, type Client } from './support/client';

// Bonus 6 over HTTP (§14, no. 6). Everything here assumes EMAIL_VERIFICATION=dev, which is
// the documented default and what the stack under test runs; `off` is a different product
// and is checked by the fact that nothing in the core suite depends on this file.

interface RegisterPayload {
  user: PublicUser;
  verifyUrl?: string;
}

interface ResendPayload {
  verifyUrl: string;
  retryAfterSeconds: number;
}

const PASSWORD = 'the-bow-of-odysseus';

// A far-future day per run, as everywhere else in this suite: it writes to a live database
// that keeps what earlier runs left behind.
const runBase = 40 + Math.floor(Math.random() * 4000);
let dayCursor = 0;

function freshOfficeDate(): OfficeDate {
  dayCursor += 1;
  return addOfficeDays(officeDateOf(nowUtc()), runBase + dayCursor);
}

function at(date: OfficeDate, hour: number): string {
  return officeMinuteOf(date, hour * 60).toISOString();
}

function tokenOf(verifyUrl: string): string {
  const token = new URL(verifyUrl, 'http://localhost').searchParams.get('token');
  expect(token, `token in ${verifyUrl}`).toBeTruthy();
  return token!;
}

/** A brand new account, still unconfirmed, with the link the response handed back. */
async function registered(prefix = 'penelope'): Promise<{ api: Client; verifyUrl: string }> {
  const api = client();
  const created = await api.post<RegisterPayload>('/api/auth/register', {
    body: { name: 'Penelope', email: uniqueEmail(prefix), password: PASSWORD },
  });
  expect(created.status).toBe(201);
  expect(created.body.user.emailVerifiedAt).toBeNull();
  expect(created.body.verifyUrl, 'register hands back the dev link').toBeDefined();
  return { api, verifyUrl: created.body.verifyUrl! };
}

async function roomId(api: Client): Promise<string> {
  const rooms = await api.get<{ rooms: Room[] }>('/api/rooms');
  const room = rooms.body.rooms.find((candidate) => candidate.slug === 'ithaca');
  expect(room, 'seeded room ithaca').toBeDefined();
  return room!.id;
}

describe('POST /api/auth/register with verification on', () => {
  it('creates the account unconfirmed and answers with a link to /verify', async () => {
    const { verifyUrl } = await registered();
    expect(verifyUrl.startsWith('/verify?token=')).toBe(true);
  });
});

describe('POST /api/auth/verify', () => {
  it('confirms the address and hands back the confirmed user', async () => {
    const { api, verifyUrl } = await registered();

    const result = await api.post<{ user: PublicUser }>('/api/auth/verify', {
      body: { token: tokenOf(verifyUrl) },
    });

    expect(result.status).toBe(200);
    expect(result.body.user.emailVerifiedAt).not.toBeNull();
  });

  it('spends the link: following it twice refuses the second time', async () => {
    const { api, verifyUrl } = await registered();
    const token = tokenOf(verifyUrl);

    expect((await api.post('/api/auth/verify', { body: { token } })).status).toBe(200);

    const again = await api.post<ErrorEnvelope>('/api/auth/verify', { body: { token } });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('VERIFICATION_INVALID');
  });

  it('answers a token nobody issued exactly as it answers a spent one', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/verify', {
      body: { token: 'not-a-token-anybody-issued' },
    });

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VERIFICATION_INVALID');
  });

  it('needs no session: the token is the credential', async () => {
    const { verifyUrl } = await registered();

    // A second browser, carrying no cookie at all.
    const stranger = await client().post('/api/auth/verify', {
      body: { token: tokenOf(verifyUrl) },
    });

    expect(stranger.status).toBe(200);
  });

  it('refuses a body without a token', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/verify', { body: {} });
    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VALIDATION_FAILED');
  });
});

describe('POST /api/auth/verify/resend', () => {
  it('issues another link and says how long the next one has to wait', async () => {
    const { api } = await registered();

    const result = await api.post<ResendPayload>('/api/auth/verify/resend');

    expect(result.status).toBe(200);
    expect(result.body.verifyUrl.startsWith('/verify?token=')).toBe(true);
    expect(result.body.retryAfterSeconds).toBe(VERIFICATION_RESEND_COOLDOWN_SECONDS);
  });

  it('refuses a second request inside the minute and carries the remaining seconds', async () => {
    const { api } = await registered();
    expect((await api.post('/api/auth/verify/resend')).status).toBe(200);

    const again = await api.post<ErrorEnvelope>('/api/auth/verify/resend');

    expect(again.status).toBe(429);
    expect(again.body.error.code).toBe('TOO_MANY_REQUESTS');
    // The client never guesses the wait: it reads it off the standard header.
    const retryAfter = Number(again.header('retry-after'));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(VERIFICATION_RESEND_COOLDOWN_SECONDS);
  });

  it('needs a session, because asking is about the account and not about an address', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/verify/resend');
    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('leaves the first link working after a second has been issued', async () => {
    const { api, verifyUrl } = await registered();
    const resent = await api.post<ResendPayload>('/api/auth/verify/resend');
    expect(resent.status).toBe(200);

    const first = await api.post('/api/auth/verify', { body: { token: tokenOf(verifyUrl) } });
    expect(first.status).toBe(200);
  });
});

describe('invariant 11: booking with an unconfirmed address', () => {
  it('refuses the booking and stores nothing', async () => {
    const { api, verifyUrl } = await registered('telemachus');
    const room = await roomId(api);
    const date = freshOfficeDate();
    const body = {
      roomId: room,
      title: 'Waiting for the ship',
      startAt: at(date, 10),
      endAt: at(date, 11),
    };

    const refused = await api.post<ErrorEnvelope>('/api/bookings', { body });

    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    // The same request, once the link has been followed: the refusal was about the account
    // and nothing else, and the slot was never taken by the attempt.
    expect(
      (await api.post('/api/auth/verify', { body: { token: tokenOf(verifyUrl) } })).status,
    ).toBe(200);
    expect((await api.post('/api/bookings', { body })).status).toBe(201);
  });

  it('never blocks reading: an unconfirmed account still sees rooms and the schedule', async () => {
    const { api } = await registered('eurylochus');
    const room = await roomId(api);
    const date = freshOfficeDate();

    const schedule = await api.get(
      `/api/rooms/${room}/bookings?from=${at(date, 9)}&to=${at(date, 19)}`,
    );

    expect(schedule.status).toBe(200);
  });
});
