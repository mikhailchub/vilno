import { describe, expect, it } from 'vitest';

import { publicUserSchema, type PublicUser } from '@/contracts/auth';
import type { ErrorEnvelope } from '@/contracts/error-codes';

import { BASE_URL, client, uniqueEmail } from './support/client';

interface UserPayload {
  user: PublicUser;
}

const PASSWORD = 'correct horse battery';

const registerBody = (email: string, password = PASSWORD) => ({
  name: 'Ivan Petrenko',
  email,
  password,
});

/** Registers a fresh account and hands back the client holding its session cookie. */
async function signedIn() {
  const email = uniqueEmail();
  const api = client();
  const created = await api.post<UserPayload>('/api/auth/register', { body: registerBody(email) });
  expect(created.status).toBe(201);
  return { api, email };
}

describe('POST /api/auth/register', () => {
  it('creates the account and answers 201 with the public user', async () => {
    const email = uniqueEmail();
    const api = client();

    const result = await api.post<UserPayload>('/api/auth/register', { body: registerBody(email) });

    expect(result.status).toBe(201);
    expect(publicUserSchema.safeParse(result.body.user).success).toBe(true);
    expect(result.body.user.email).toBe(email);
    expect(result.body.user.name).toBe('Ivan Petrenko');
    expect(result.body.user.emailVerifiedAt).toBeNull();
    // Nothing about the password may travel back, not even its hash.
    expect(JSON.stringify(result.body)).not.toContain('argon2');
    expect(JSON.stringify(result.body)).not.toContain(PASSWORD);
  });

  it('stores the normalised address, whatever case and padding it arrived in', async () => {
    const email = uniqueEmail('ivan');
    const api = client();

    const result = await api.post<UserPayload>('/api/auth/register', {
      body: registerBody(`  ${email.toUpperCase()}  `),
    });

    expect(result.status).toBe(201);
    expect(result.body.user.email).toBe(email);
  });

  it('rejects the same address in another case and with padding as 409 EMAIL_TAKEN', async () => {
    const email = uniqueEmail();
    const api = client();
    await api.post('/api/auth/register', { body: registerBody(email) });

    const again = await client().post<ErrorEnvelope>('/api/auth/register', {
      body: registerBody(`  ${email.toUpperCase()} `),
    });

    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('EMAIL_TAKEN');
    expect(again.body.error.fieldErrors?.email).toBeDefined();
  });

  it('rejects a 7 character password as 400 with a field error', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/register', {
      body: registerBody(uniqueEmail(), 'sevench'),
    });

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VALIDATION_FAILED');
    expect(result.body.error.fieldErrors?.password).toBe('must be 8 to 72 characters');
  });

  it('accepts a 72 character cyrillic password and lets it log in again', async () => {
    // 72 characters, 144 bytes: a hasher that truncated at 72 bytes would accept the first
    // half of this password at login. It must not.
    const password = 'я'.repeat(72);
    const email = uniqueEmail();
    const api = client();

    const created = await api.post('/api/auth/register', { body: registerBody(email, password) });
    expect(created.status).toBe(201);

    const half = await client().post<ErrorEnvelope>('/api/auth/login', {
      body: { email, password: 'я'.repeat(36) },
    });
    expect(half.status).toBe(401);

    const full = await client().post<UserPayload>('/api/auth/login', { body: { email, password } });
    expect(full.status).toBe(200);
    expect(full.body.user.email).toBe(email);
  });

  it('rejects an address that is not an address', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/register', {
      body: registerBody('not-an-address'),
    });

    expect(result.status).toBe(400);
    expect(result.body.error.fieldErrors?.email).toBeDefined();
  });

  it('rejects a blank name', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/register', {
      body: { name: '   ', email: uniqueEmail(), password: PASSWORD },
    });

    expect(result.status).toBe(400);
    expect(result.body.error.fieldErrors?.name).toBeDefined();
  });

  it('signs the new account in, so registration is never a dead end', async () => {
    const { api } = await signedIn();

    const me = await api.get<UserPayload>('/api/auth/me');

    expect(me.status).toBe(200);
  });
});

describe('the session cookie', () => {
  it('is httpOnly, lax, rooted at / and lasts seven days', async () => {
    const api = client();
    const result = await api.post('/api/auth/register', { body: registerBody(uniqueEmail()) });

    const cookie = result.setCookie.find((line) => line.startsWith('session='));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Path=\//i);
    expect(cookie).toMatch(/Max-Age=604800/i);
    // COOKIE_SECURE is false on the documented http path; a Secure flag here would mean
    // the cookie is silently dropped and login appears to do nothing.
    expect(cookie).not.toMatch(/Secure/i);
  });

  it('survives across requests, which is what a reload does', async () => {
    const { api, email } = await signedIn();

    const first = await api.get<UserPayload>('/api/auth/me');
    const second = await api.get<UserPayload>('/api/auth/me');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.user.email).toBe(email);
    expect(second.body.user.id).toBe(first.body.user.id);
  });

  it('is refused when the token has been tampered with', async () => {
    const { api } = await signedIn();
    const token = api.cookie('session');
    expect(token).toBeDefined();
    // Flip the FIRST character of the signature: same shape, wrong signature.
    //
    // Not the last one. An HS256 signature is 32 bytes in 43 base64url characters, and 43
    // characters carry 258 bits — so the final character's low two bits decode to nothing,
    // and one flip in sixteen lands on a different character that means the same 32 bytes.
    // The token then verifies and this test reports a forgery accepted once every dozen or
    // so runs, blaming the application for arithmetic that happened here.
    const segments = (token ?? '').split('.');
    const signature = segments[2] ?? '';
    const forged = [
      segments[0],
      segments[1],
      `${signature.startsWith('a') ? 'b' : 'a'}${signature.slice(1)}`,
    ].join('.');
    api.setCookie('session', forged);

    const me = await api.get<ErrorEnvelope>('/api/auth/me');

    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('is never cached: responses carrying a user say no-store', async () => {
    const { api } = await signedIn();

    const me = await api.get('/api/auth/me');

    expect(me.header('cache-control')).toContain('no-store');
  });
});

describe('GET /api/auth/me', () => {
  it('answers 401 UNAUTHENTICATED without a cookie', async () => {
    const result = await client().get<ErrorEnvelope>('/api/auth/me');

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('POST /api/auth/login', () => {
  it('accepts the registered address in any case, with padding', async () => {
    const { email } = await signedIn();
    const api = client();

    const result = await api.post<UserPayload>('/api/auth/login', {
      body: { email: `  ${email.toUpperCase()}  `, password: PASSWORD },
    });

    expect(result.status).toBe(200);
    expect(result.body.user.email).toBe(email);
    expect(api.cookie('session')).toBeDefined();
  });

  it('answers 401 INVALID_CREDENTIALS for a wrong password', async () => {
    const { email } = await signedIn();

    const result = await client().post<ErrorEnvelope>('/api/auth/login', {
      body: { email, password: 'wrong horse battery' },
    });

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('answers the same code for an address nobody registered', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/login', {
      body: { email: uniqueEmail('ghost'), password: PASSWORD },
    });

    expect(result.status).toBe(401);
    // Identical to the wrong-password answer on purpose: a different one would turn the
    // login form into a directory of who has an account here.
    expect(result.body.error.code).toBe('INVALID_CREDENTIALS');
  });
});

describe('POST /api/auth/logout', () => {
  it('answers 204, clears the cookie and leaves the next request unauthenticated', async () => {
    const { api } = await signedIn();

    const result = await api.post('/api/auth/logout');

    expect(result.status).toBe(204);
    expect(api.cookie('session')).toBeUndefined();
    const me = await api.get<ErrorEnvelope>('/api/auth/me');
    expect(me.status).toBe(401);
  });

  it('answers 204 without a session too: the caller got what they asked for', async () => {
    const result = await client().post('/api/auth/logout');

    expect(result.status).toBe(204);
  });
});

describe('the origin check', () => {
  const ownOrigin = new URL(BASE_URL).origin;

  it('refuses a mutating request that names another site', async () => {
    const result = await client().post<ErrorEnvelope>('/api/auth/register', {
      body: registerBody(uniqueEmail()),
      headers: { origin: 'https://evil.example' },
    });

    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe('FORBIDDEN');
  });

  it('lets a mutating request from our own origin through', async () => {
    const result = await client().post<UserPayload>('/api/auth/register', {
      body: registerBody(uniqueEmail()),
      headers: { origin: ownOrigin },
    });

    expect(result.status).toBe(201);
  });

  it('does not block a read, which changes nothing', async () => {
    const { api } = await signedIn();

    const me = await api.get<UserPayload>('/api/auth/me', {
      headers: { origin: 'https://evil.example' },
    });

    expect(me.status).toBe(200);
  });
});
