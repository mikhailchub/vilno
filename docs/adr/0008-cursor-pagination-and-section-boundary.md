# 8. Cursor pagination and the boundary between upcoming and past

**Status:** accepted

## Context

"My bookings" has two sections, upcoming and past, and the past one has to paginate. Two
questions need answering precisely: where the boundary between the sections runs, and how the
next page is addressed.

Both have an obvious answer that is subtly wrong. For the boundary, comparing `start_at` against
now puts a meeting that is happening **right now** into the past, where it can no longer be
cancelled — while the reader is sitting in it. For pagination, `OFFSET` shifts under
concurrent inserts, so a row can appear twice or not at all across two page requests.

## Options for the boundary

1. `start_at > now()` for upcoming. A booking in progress falls into the past section.
2. `end_at > now()` for upcoming. A booking in progress stays visible and cancellable.

## Options for pagination

1. **`LIMIT`/`OFFSET`.** Trivial, and unstable exactly when the data changes.
2. **A cursor over the sort key.** Stable, and the sort key has to be unique.
3. **Page tokens in a server-side table.** Robust and far more machinery than a list of past
   meetings deserves.

## Decision

The boundary is a single predicate with neither gap nor overlap:

```
upcoming := end_at >  now()   ORDER BY start_at ASC
past     := end_at <= now()   ORDER BY start_at DESC
```

A booking in progress is upcoming. The same predicate also decides whether the cancel button is
enabled, so the list and the button cannot disagree.

Pagination is a keyset cursor over `(start_at, id)`. `start_at` alone is not unique — two rooms
can be booked for the same half hour by the same person — so the id is the tiebreaker that makes
the ordering total, and therefore makes the cursor exact. The response carries `nextCursor`, and
its absence is what "no more rows" means. Page size defaults to 10 and is capped at 50.

The index `bookings_user_end_idx (user_id, end_at)` serves both sections.

The schedule read has a separate limit of its own: `to - from` may not exceed 31 days, otherwise
400 `RANGE_TOO_LARGE`. The interface never asks for more than seven, and the cap means no single
request can scan the whole table.

## Consequences

- A meeting that is running right now appears where the reader expects it and can still be
  cancelled.
- Pages are stable while other people are booking, which is what the `OFFSET` version would not
  have been.
- The cursor is opaque to the reader but decodable by anyone; it carries no authority, since
  every query is already scoped to the session's user.
- Jumping to page N is not possible. Nothing in scope asks for it, and "load more" is the
  interaction the screen actually has.
- The demo data seeds thirty past bookings on purpose, so the pagination is visible on a fresh
  install rather than needing a reviewer to manufacture history first.
