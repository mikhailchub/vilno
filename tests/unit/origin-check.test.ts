import { describe, expect, it } from 'vitest';

import { ApiError } from '@/server/http/errors';
import { assertSameOrigin, isAllowedOrigin } from '@/server/http/origin-check';

describe('isAllowedOrigin', () => {
  it('allows an origin whose host is the requested host', () => {
    expect(isAllowedOrigin('http://localhost:3000', 'localhost:3000')).toBe(true);
    expect(isAllowedOrigin('https://vilno.example', 'vilno.example')).toBe(true);
  });

  it('rejects another site', () => {
    expect(isAllowedOrigin('https://evil.example', 'vilno.example')).toBe(false);
  });

  it('rejects another port on the same name', () => {
    expect(isAllowedOrigin('http://localhost:3001', 'localhost:3000')).toBe(false);
  });

  it('rejects the literal null a sandboxed iframe sends', () => {
    expect(isAllowedOrigin('null', 'vilno.example')).toBe(false);
  });

  it('rejects an unparseable origin', () => {
    expect(isAllowedOrigin('not a url', 'vilno.example')).toBe(false);
  });

  it('allows a missing origin, which means a client with no site to be cross to', () => {
    expect(isAllowedOrigin(null, 'vilno.example')).toBe(true);
  });

  it('rejects a stated origin when the host is unknown', () => {
    expect(isAllowedOrigin('https://vilno.example', null)).toBe(false);
    expect(isAllowedOrigin('https://vilno.example', '')).toBe(false);
  });
});

const request = (method: string, headers: Record<string, string>): Request =>
  new Request('http://localhost:3000/api/auth/logout', { method, headers });

describe('assertSameOrigin', () => {
  it('passes a mutating request from our own origin', () => {
    expect(() =>
      assertSameOrigin(
        request('POST', { origin: 'http://localhost:3000', host: 'localhost:3000' }),
      ),
    ).not.toThrow();
  });

  it('rejects a mutating request from another site with FORBIDDEN', () => {
    try {
      assertSameOrigin(request('POST', { origin: 'https://evil.example', host: 'localhost:3000' }));
      expect.unreachable('expected a FORBIDDEN error');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).code).toBe('FORBIDDEN');
      expect((error as ApiError).status).toBe(403);
    }
  });

  it('lets a read from another site through: it changes nothing', () => {
    expect(() =>
      assertSameOrigin(request('GET', { origin: 'https://evil.example', host: 'localhost:3000' })),
    ).not.toThrow();
  });

  it('lets a mutating request with no origin through', () => {
    expect(() => assertSameOrigin(request('POST', { host: 'localhost:3000' }))).not.toThrow();
  });
});
