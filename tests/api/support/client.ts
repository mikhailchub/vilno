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
    return {
      status: response.status,
      body: (text === '' ? undefined : JSON.parse(text)) as T,
      setCookie,
      header: (name) => response.headers.get(name),
    };
  };

  return {
    get: (path, options = {}) => send('GET', path, options),
    post: (path, options = {}) => send('POST', path, options),
    delete: (path, options = {}) => send('DELETE', path, options),
    cookie: (name) => jar.get(name),
    setCookie: (name, value) => {
      jar.set(name, value);
    },
  };
}

/** A fresh address per test, so the suite never depends on the state of the database. */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}.${crypto.randomUUID()}@example.test`;
}
