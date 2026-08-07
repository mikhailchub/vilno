# 9. Custom, type-checked translation dictionaries

**Status:** accepted

## Context

The interface has to be complete in English and Ukrainian. "Complete" is the operative word: the
failure mode worth designing against is not a missing translation file but a single raw key
leaking into the interface — `schedule.bookedBy` rendered where a sentence belongs — because one
locale gained a string and the other did not.

That failure is invisible to a type checker if translations are a `Record<string, string>`, and
invisible to a test suite unless a test walks both objects and compares them.

## Options

1. **An i18n library (`i18next`, `next-intl`).** Plural rules, interpolation, namespaces,
   lazy-loading — and its own key-resolution behaviour, which typically falls back to printing
   the key. It also brings runtime configuration and a message format to learn.
2. **Two plain objects and the type checker.** No dependency, no message format, and the shape
   of one object can be made the contract for the other.

## Decision

Two modules, `src/i18n/en.ts` and `src/i18n/uk.ts`. English is the structural source of truth:

```ts
export const en = {
  errors: { SLOT_TAKEN: 'This slot is already booked' },
  schedule: { bookedBy: (name: string) => `Booked by ${name}` },
};
export type Dictionary = typeof en;

export const uk: Dictionary = {
  /* ... */
};
```

`as const` is deliberately **not** used. With it, every value would become a literal type and
`uk` would be required to contain the English strings themselves. Without it, TypeScript infers
the exact **shape** — every key, every nesting level, every function signature — while widening
the values to `string`. A missing key, an extra key, wrong nesting or a parameter list that
drifted is a `npm run typecheck` failure.

Parameterised strings are functions rather than templates with placeholders, so their arguments
are checked between locales too, and pluralisation is written where it belongs: Ukrainian needs
three forms, and `countForm(count, one, few, many)` says so in the dictionary instead of hiding
it in a library's configuration.

A runtime test walks both objects, compares the full set of key paths and asserts no value is an
empty string. It exists to catch the one case types cannot: somebody typing `uk` as `any`.

Locale resolution is `locale` cookie, then `Accept-Language`, then the `DEFAULT_LOCALE` variable.
All of those are readable on the server, so the first render is already in the right language —
unlike the time zone, which has no server-side signal at all and needs the bootstrap of ADR-3.
Naming the contrast is the point: the two mechanisms differ because the two signals differ.

Rooms carry `name_en` and `name_uk` columns. An English interface listing only Ukrainian room
names is the same mixed-locale result, one layer down. Booking titles stay a single string —
they are user input, not product text.

Dates and times in forms use custom controls. Native `<input type="date">` and
`<input type="time">` take their format from the operating system's locale rather than the
application's, which puts an unpredictable format inside a screen that otherwise controls its
own. The slot selector also has a second benefit: there are twenty slots, so picking from a list
makes an unaligned start time unreachable from the interface.

## Consequences

- No i18n dependency, and no raw key can reach the screen without failing the build first.
- Adding a string means adding it twice, and the type checker names the second place.
- The dictionaries carry a little more than words: numerals one to twelve and the genitive
  weekday forms in both languages, because a series says "3 of 8" and a date says "3rd of
  March" differently in each.
