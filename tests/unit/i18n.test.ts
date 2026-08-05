import { describe, expect, it } from 'vitest';

import { en } from '@/i18n/en';
import { uk } from '@/i18n/uk';

/**
 * Walks a dictionary and records the dotted path of every leaf (a string or a parameterised
 * string function). `uk: Dictionary` already makes a missing or extra key a `typecheck`
 * failure (§9.1); this walk is the second, independent check the plan calls for — one that
 * would still catch a leaf retyped as `any` and a key silently emptied.
 */
function collectLeaves(value: unknown, prefix: string, paths: Set<string>, empty: string[]): void {
  if (typeof value === 'string') {
    paths.add(prefix);
    if (value.trim().length === 0) empty.push(prefix);
    return;
  }
  if (typeof value === 'function') {
    paths.add(prefix);
    return;
  }
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, nested] of Object.entries(value)) {
      collectLeaves(nested, prefix === '' ? key : `${prefix}.${key}`, paths, empty);
    }
    return;
  }
  throw new TypeError(`unexpected dictionary leaf at "${prefix}": ${typeof value}`);
}

function walk(dictionary: object): { paths: Set<string>; empty: string[] } {
  const paths = new Set<string>();
  const empty: string[] = [];
  collectLeaves(dictionary, '', paths, empty);
  return { paths, empty };
}

describe('locale dictionaries', () => {
  it('cover exactly the same set of key paths', () => {
    const enPaths = walk(en).paths;
    const ukPaths = walk(uk).paths;
    expect([...ukPaths].sort()).toEqual([...enPaths].sort());
  });

  it('has no empty string values in en', () => {
    expect(walk(en).empty).toEqual([]);
  });

  it('has no empty string values in uk', () => {
    expect(walk(uk).empty).toEqual([]);
  });
});
