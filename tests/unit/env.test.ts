import { describe, expect, it } from 'vitest';

import { parseEnv } from '@/server/env';

// Mirrors what the web container receives on the documented docker path: the values that
// compose.yaml injects when .env is a plain copy of .env.example.
const dockerDefaults = {
  DATABASE_URL: 'postgres://vilno:vilno@db:5432/vilno',
  SESSION_SECRET: 'dev-secret-change-me-0123456789abcdef',
  COOKIE_SECURE: 'false',
  OFFICE_TZ: 'Europe/Kyiv',
  NOTIFY_BEFORE_MINUTES: '10',
  EMAIL_VERIFICATION: 'dev',
  DEFAULT_LOCALE: 'en',
};

describe('parseEnv', () => {
  it('accepts the documented docker defaults and coerces types', () => {
    const env = parseEnv(dockerDefaults);
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.NOTIFY_BEFORE_MINUTES).toBe(10);
    expect(env.EMAIL_VERIFICATION).toBe('dev');
    expect(env.DEFAULT_LOCALE).toBe('en');
  });

  it('names the variable and the actual length for a short SESSION_SECRET', () => {
    expect(() => parseEnv({ ...dockerDefaults, SESSION_SECRET: 'short-secret' })).toThrow(
      'SESSION_SECRET must be at least 32 characters, got 12',
    );
  });

  it('rejects a missing DATABASE_URL by name', () => {
    const { DATABASE_URL: _omitted, ...rest } = dockerDefaults;
    expect(() => parseEnv(rest)).toThrow(/DATABASE_URL/);
  });

  it('rejects a non-postgres DATABASE_URL', () => {
    expect(() => parseEnv({ ...dockerDefaults, DATABASE_URL: 'mysql://x@db/y' })).toThrow(
      /DATABASE_URL must be a postgres:\/\/ connection URL/,
    );
  });

  it('rejects an unknown office time zone', () => {
    expect(() => parseEnv({ ...dockerDefaults, OFFICE_TZ: 'Europe/Nowhere' })).toThrow(
      /OFFICE_TZ must be a valid IANA time zone, got "Europe\/Nowhere"/,
    );
  });

  it('rejects a non-numeric NOTIFY_BEFORE_MINUTES', () => {
    expect(() => parseEnv({ ...dockerDefaults, NOTIFY_BEFORE_MINUTES: 'soon' })).toThrow(
      /NOTIFY_BEFORE_MINUTES/,
    );
  });

  it('lists every broken variable at once', () => {
    expect(() =>
      parseEnv({ ...dockerDefaults, SESSION_SECRET: 'tiny', DEFAULT_LOCALE: 'fr' }),
    ).toThrow(/SESSION_SECRET[\s\S]*DEFAULT_LOCALE/);
  });
});
