import { describe, expect, it } from 'vitest';

import { findTimePrimitives, isGuardedPath } from '../../scripts/guard-time.mjs';

// Unlike guard-text, this guard never scans its own test file — only src/** is guarded — so
// the fixtures below can spell the forbidden calls out literally.
describe('findTimePrimitives', () => {
  it('accepts luxon-based time code', () => {
    expect(findTimePrimitives("DateTime.fromISO('2026-07-20', { zone: OFFICE_TZ })")).toEqual([]);
  });

  it('accepts Date as a type annotation and inside identifiers', () => {
    expect(findTimePrimitives('const nextUpdate: Date = nowUtc();')).toEqual([]);
    expect(findTimePrimitives('officeDateOf(instant)')).toEqual([]);
  });

  it('flags new Date()', () => {
    expect(findTimePrimitives('const t = new Date();')).toEqual([
      { line: 1, column: 11, label: 'new Date()' },
    ]);
  });

  it('flags new Date() regardless of spacing', () => {
    expect(findTimePrimitives('start = new  Date (iso);')).toHaveLength(1);
  });

  it('flags Date.now()', () => {
    expect(findTimePrimitives('if (Date.now() > deadline) return;')).toEqual([
      { line: 1, column: 5, label: 'Date.now()' },
    ]);
  });

  it('flags getTimezoneOffset()', () => {
    expect(findTimePrimitives('const shift = when.getTimezoneOffset();')).toHaveLength(1);
  });

  it('flags a primitive hiding in a comment, where it waits to be pasted', () => {
    expect(findTimePrimitives('// fallback: new Date(value)')).toHaveLength(1);
  });

  it('reports every occurrence with 1-based positions', () => {
    const text = ['const a = Date.now();', 'const b = new Date(a);'].join('\n');

    expect(findTimePrimitives(text)).toEqual([
      { line: 1, column: 11, label: 'Date.now()' },
      { line: 2, column: 11, label: 'new Date()' },
    ]);
  });
});

describe('isGuardedPath', () => {
  it('guards product sources under src/', () => {
    expect(isGuardedPath('src/server/services/bookings.ts')).toBe(true);
    expect(isGuardedPath('src/app/page.tsx')).toBe(true);
    expect(isGuardedPath('src/contracts/instant.ts')).toBe(true);
  });

  it('exempts the time module itself', () => {
    expect(isGuardedPath('src/domain/time/office.ts')).toBe(false);
  });

  it('leaves tests and scripts outside the boundary', () => {
    expect(isGuardedPath('tests/unit/time/office.test.ts')).toBe(false);
    expect(isGuardedPath('scripts/migrate.ts')).toBe(false);
  });

  it('skips non-source files under src/', () => {
    expect(isGuardedPath('src/app/globals.css')).toBe(false);
  });
});
