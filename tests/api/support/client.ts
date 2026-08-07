// A browser-shaped HTTP client for the API suite: it keeps a cookie jar, so "the session
// survives" can be asserted the way a user experiences it — a second request that carries
// nothing but the cookie the first one handed out.
//
// No Origin header is sent by default. That is what curl and CI do, and §8.1 says a request
// without one passes the origin check; the tests that care about that header set it
// themselves.

export const BASE_URL = process.env.TEST_BASE_URL ?? 'http://localhost:3000';

export interface ApiResult<T> {
  readonly status: number;
  readonly body: T;
  /** Raw Set-Cookie lines, for the tests that assert cookie attributes. */
  readonly setCookie: readonly string[];
  header(name: string): string | null;
}

export interface SendOptions {
  readonly body?: unknown;
  readonly headers?: Record<string, string>;
}

export interface Client {
  get<T>(path: string, options?: SendOptions): Promise<ApiResult<T>>;
  post<T>(path: string, options?: SendOptions): Promise<ApiResult<T>>;
  delete<T>(path: string, options?: SendOptions): Promise<ApiResult<T>>;
  /** The current value of a stored cookie, or undefined once it has been cleared. */
  cookie(name: string): string | undefined;
  /** Replaces the jar, to imitate a different browser or a tampered cookie. */
  setCookie(name: string, value: string): void;
}

/** Every booking a spec file has created, with the client that may cancel it. */
const createdBookings: { owner: Client; id: string }[] = [];

/**
 * A series is remembered occurrence by occurrence rather than as one `scope=series` handle
 * on its first: some specs cancel that first occurrence themselves, and a handle on a row
 * that is already gone would release nothing and leave the rest of the series standing.
 */
function rememberBooking(owner: Client, path: string, status: number, body: unknown): void {
  if (status !== 201) return;
  const { pathname } = new URL(path, BASE_URL);

  if (pathname === '/api/bookings') {
    const id = (body as { booking?: { id?: unknown } } | undefined)?.booking?.id;
    if (typeof id === 'string') createdBookings.push({ owner, id });
    return;
  }

  if (pathname === '/api/bookings/series') {
    for (const booking of (body as { bookings?: { id?: unknown }[] } | undefined)?.bookings ?? []) {
      if (typeof booking.id === 'string') createdBookings.push({ owner, id: booking.id });
    }
  }
}

/**
 * Cancels everything the current spec file booked, through the API and as the owner, which
 * is the only door this suite has (§2).
 *
 * The suite writes to a live database that keeps whatever it is given, so tests aim at a
 * random far-future day to stay out of each other's way. That only works while those days
 * are mostly free: without this, every run leaves ~20 days occupied for good, and after a
 * few dozen runs a new run draws a day some earlier one already took and fails on a
 * `SLOT_TAKEN` nobody wrote a test for. Releasing them keeps the odds where they were on
 * the first run — and leaves the reviewer's stack as the suite found it.
 *
 * Failures are ignored on purpose: a booking the test itself cancelled answers 404, which is
 * already the state this wants.
 */
export async function releaseCreatedBookings(): Promise<void> {
  const pending = createdBookings.splice(0);
  await Promise.all(
    pending.map(({ owner, id }) => owner.delete(`/api/bookings/${id}`).catch(() => undefined)),
  );
}

const unreachable = (cause: unknown): Error =>
  new Error(
    `No application answering at ${BASE_URL}. Start the stack first:\n` +
      '  docker compose up -d --build --wait\n' +
      'If WEB_PORT is not 3000, the suite follows it from .env; ' +
      'TEST_BASE_URL overrides both.',
    { cause },
  );

export function client(): Client {
  const jar = new Map<string, string>();

  const send = async <T>(
    method: string,
    path: string,
    options: SendOptions,
  ): Promise<ApiResult<T>> => {
    const headers: Record<string, string> = { ...options.headers };
    if (jar.size > 0) {
      headers.cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
    }
    if (options.body !== undefined) {
      headers['content-type'] = 'application/json';
    }

    let response: Response;
    try {
      response = await fetch(new URL(path, BASE_URL), {
        method,
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch (cause) {
      throw unreachable(cause);
    }

    const setCookie = response.headers.getSetCookie();
    for (const line of setCookie) {
      const [pair] = line.split(';');
      const separator = pair === undefined ? -1 : pair.indexOf('=');
      if (pair === undefined || separator === -1) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1);
      // An empty value is how a Set-Cookie retires a cookie; the jar drops it, as a
      // browser would, so the next request goes out unauthenticated.
      if (value === '') {
        jar.delete(name);
      } else {
        jar.set(name, value);
      }
    }

    const text = await response.text();
    const body = (text === '' ? undefined : JSON.parse(text)) as T;
    if (method === 'POST') rememberBooking(api, path, response.status, body);

    return {
      status: response.status,
      body,
      setCookie,
      header: (name) => response.headers.get(name),
    };
  };

  const api: Client = {
    get: (path, options = {}) => send('GET', path, options),
    post: (path, options = {}) => send('POST', path, options),
    delete: (path, options = {}) => send('DELETE', path, options),
    cookie: (name) => jar.get(name),
    setCookie: (name, value) => {
      jar.set(name, value);
    },
  };
  return api;
}

/** A fresh address per test, so the suite never depends on the state of the database. */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}.${crypto.randomUUID()}@example.test`;
}

/**
 * Follows the confirmation link a registration handed back, which is what every test that
 * goes on to book has to do while EMAIL_VERIFICATION=dev: invariant 11 refuses an
 * unconfirmed account (§14, no. 6).
 *
 * `undefined` is not a failure — that is what the bonus being switched off looks like, and a
 * suite that insisted on the link would fail against a perfectly correct `off` deployment.
 * Returns the status so a caller can assert on it.
 */
export async function confirmEmail(api: Client, verifyUrl: string | undefined): Promise<number> {
  if (verifyUrl === undefined) return 200;
  const token = new URL(verifyUrl, BASE_URL).searchParams.get('token');
  const result = await api.post('/api/auth/verify', { body: { token } });
  return result.status;
}
