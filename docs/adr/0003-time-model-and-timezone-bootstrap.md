# 3. Time model, grid axis semantics and time-zone bootstrap

**Status:** accepted

## Context

Three requirements pull in different directions. Office hours are 09:00 to 19:00 **in the office
zone**. Everyone reads the schedule **in their own** zone. And the grid is a week view, so it
needs an axis of days and an axis of half hours that stay stable as the reader's offset changes.

On top of that, server-side rendering does not know the browser's zone: there is no request
header carrying it. The naive repair — render in the office zone and correct on the client —
produces either a flash of somebody else's time or a hydration mismatch.

## Options for the axes

1. **Columns are the reader's local days.** Intuitive for a reader in the office zone. For a
   large offset an office day splits across two columns, the week gains partly empty columns at
   its edges, and the working-hours check stops lining up with what is on screen.
2. **Columns are office calendar days, rows are the office half hours.** The grid stays exactly
   20 rows by 7 columns at any offset; only the labels move.

## Options for the bootstrap

1. **Guess from `Accept-Language` or the IP.** Wrong often enough to be worse than not guessing.
2. **Render in the office zone, fix up on the client.** The flash, or the mismatch, or both.
3. **Render a skeleton on the very first visit, let the client report its zone once.** One extra
   round trip, on the first visit only, and nothing incorrect is ever displayed.

## Decision

Columns are office calendar days; rows are the 20 bookable office half hours, drawn inside a
wider 07:00-21:00 frame so the window has something around it to be an edge against. Every cell
carries its own UTC instant and is labelled in the reader's zone. A cell that falls on a
different local date carries `userDateShift` of `-1` or `+1` and is badged accordingly.

All time arithmetic lives in `src/domain/time/**` and goes through Luxon. Manual offset
arithmetic is banned, and so is constructing dates anywhere else: an ESLint rule plus
`scripts/guard-time.mjs` reject `new Date(...)` and `Date.now()` outside that module. The server
never accepts a client's idea of "now" — the API takes ISO instants and checks everything
against `nowUtc()`.

The zone is resolved server-side, read-only, in this order: `?tz=` in the query, then the `tz`
cookie, then nothing. "Nothing" is the bootstrap path: the page renders the grid skeleton, and
`<TimezoneSync>` reads `Intl.DateTimeFormat().resolvedOptions().timeZone` in a `useEffect`,
writes the cookie and refreshes once. A server component never writes the cookie — Next.js does
not allow it during render, and a `useEffect` runs after hydration, so a mismatch is impossible
by construction. The cookie's value is validated against the platform's zone list on every read;
an invalid one falls back to the office zone silently.

The locale needs no such dance: `Accept-Language` is a deterministic server-side signal, so the
locale is correct on the very first render.

## Consequences

- The grid is 140 cells in Kyiv, Berlin, Tokyo and Los Angeles alike, which is what the unit
  tests assert.
- DST never adds or drops a row: the office zone shifts at 03:00, outside the window. Only the
  UTC projection moves, so the working window is computed per office date and the week's range
  takes the minimum and maximum across it. When the office zone and the reader's zone switch on
  different dates — a two-to-three-week window each spring and autumn — `weekHasOffsetSplit()`
  detects it and the diverging column headers are badged. It is never silently wrong.
- Slot alignment and working hours are **not** database CHECK constraints. A CHECK must be
  immutable, and every function that decomposes a `timestamptz` into office-local components is
  merely stable. The split is deliberate: the database holds what is cheap and zone-independent
  (ordering, duration, title length, non-overlap), and the office-calendar semantics live in
  `src/domain/`, where unit tests cover them without a database at all.
- A reviewer can force any zone with `?tz=Asia/Tokyo`; the first frame is already correct and
  the choice survives navigation because the client writes it to the cookie afterwards.
