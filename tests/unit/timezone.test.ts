import { describe, expect, it } from 'vitest';

import { OFFICE_TZ } from '@/domain/time';
import { selectTimeZone } from '@/server/timezone';

describe('selectTimeZone', () => {
  it('gives a valid query preference priority over the cookie', () => {
    expect(selectTimeZone('Asia/Tokyo', 'Europe/Berlin')).toBe('Asia/Tokyo');
  });

  it('uses a valid cookie when the query preference is absent', () => {
    expect(selectTimeZone(undefined, 'America/Los_Angeles')).toBe('America/Los_Angeles');
  });

  it('returns bootstrap mode when neither signal exists', () => {
    expect(selectTimeZone(undefined, undefined)).toBeNull();
  });

  it.each(['Not/AZone', ['Asia/Tokyo', 'Europe/Berlin']])(
    'ignores an invalid query preference when the cookie is valid',
    (query) => {
      expect(selectTimeZone(query, 'Europe/Berlin')).toBe('Europe/Berlin');
    },
  );

  it('falls back for an invalid query preference without a valid cookie', () => {
    expect(selectTimeZone('Not/AZone', undefined)).toBe(OFFICE_TZ);
  });

  it('falls back for an invalid cookie preference', () => {
    expect(selectTimeZone(undefined, '; DROP TABLE')).toBe(OFFICE_TZ);
  });
});
