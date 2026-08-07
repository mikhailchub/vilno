# 6. Cancelling is a hard delete, and what that gives the notifications

**Status:** accepted

## Context

A booking can be cancelled by the person who made it, and by nobody else. Nothing in scope shows
cancelled bookings, reports on them, or restores them.

Separately, the notification bonus has a requirement that is easy to state and easy to get
wrong: a notification about a booking ending must **not** arrive if either that booking or the
one following it has been cancelled.

## Options

1. **Soft delete.** A `cancelled_at` column, and every read filtered on it. History is kept and
   an undo becomes possible.
2. **Hard delete.** The row goes away.

## Decision

Cancellation is `DELETE FROM bookings WHERE id = $1 AND user_id = $2 RETURNING id`. Ownership is
part of the statement rather than a check before it, so there is no window between deciding and
doing. When it returns no rows, one clarifying `SELECT user_id FROM bookings WHERE id = $1`
distinguishes 403 from 404 — and that extra read only ever runs on the miss path.

Soft delete was rejected on a specific technical ground rather than on taste. The exclusion
constraint of ADR-4 would have to become a partial one, `WHERE cancelled_at IS NULL`, and the
guarantee that makes the whole overlap story simple would start depending on a nullable column
being maintained correctly everywhere.

The notification row then leans on the same decision. It references **both** bookings —
`booking_id` and `next_booking_id` — with `ON DELETE CASCADE` on each. Cancelling either one
physically removes the notification.

## Consequences

- "No notification if either booking is cancelled" is enforced by the schema, not by code. There
  is no window in which an already-created notification outlives the cancellation it should have
  been retracted by, because the delete takes it along in the same statement.
- If somebody else books the freed slot, the pair is genuinely new and a notification may arise
  again. That is correct, not a bug.
- Cancelling the last occurrence of a series also removes the now-empty series row
  (`dropEmptySeries`). The cascade only runs series to bookings, so without that step
  `booking_series` would collect rows no query ever reaches again.
- There is no history of cancellations and no undo. Both are out of scope; if either arrives
  later, it lands as an events table beside `bookings`, not as a flag inside it, so the
  exclusion constraint stays untouched.
- The delete scope for a series occurrence is `?scope=occurrence|series`, defaulting to
  `occurrence`. An unreadable value falls back to `occurrence` rather than 400: `?scope=typo` is
  not a request to cancel more than was asked for, and the default should be the reversible act.
