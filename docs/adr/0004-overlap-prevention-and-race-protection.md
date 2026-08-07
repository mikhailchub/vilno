# 4. Overlap prevention and race protection

**Status:** accepted

## Context

Two bookings for one room must not overlap. Touching bookings must not count as an overlap:
10:00-11:00 and 11:00-12:00 are two valid reservations. And when two people submit the same slot
at the same moment, exactly one of them must end up with it.

The last part is the interesting one. A check-then-insert has a window between the check and the
insert, and no amount of care in application code closes it — both requests read an empty slot,
both proceed, both insert.

## Options

1. **Check before insert, and accept the window.** Simple, correct almost always, wrong exactly
   when two people race, which is the case the requirement is about.
2. **Serialize on the room.** An advisory lock or `SELECT ... FOR UPDATE` on the room row around
   every booking. Correct, but it makes the room a bottleneck and adds a protocol every future
   writer has to remember to join.
3. **`SERIALIZABLE` transactions.** Correct, and pushes the failure into retry logic that has to
   be written and tested.
4. **A database constraint that makes the overlap unrepresentable.** PostgreSQL's
   `EXCLUDE USING gist` over `(room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&)`.

## Decision

Two layers, with clearly separated jobs.

The friendly layer is an indexed lookup before the insert:
`WHERE room_id = $1 AND start_at < $3 AND end_at > $2`. It exists so the normal case produces a
useful message rather than a constraint violation. The definitive layer is the exclusion
constraint, which the race loses against: both requests pass the lookup, the constraint admits
exactly one `INSERT`, and the other comes back as SQLSTATE `23P01`, which is mapped to the same
`SLOT_TAKEN` / 409 the friendly path returns. The client cannot tell the two apart, and should
not be able to. No transaction is needed — one constraint on one statement is the whole
guarantee.

The half-open interval is the single definition of overlap in the project. It appears once in
`src/domain/overlap.ts` as `a.start < b.end && b.start < a.end`, once in the SQL predicate above
and once in the range type's `'[)'` bound. Touching is therefore not a conflict anywhere.

A weekly series is the same idea, widened. Occurrences are materialised rows sharing a
`series_id`, anchored to `first_office_date` in office wall-clock time so a DST change does not
move "every Tuesday at 10:00". Creation is: compute the occurrences, check each against the pure
invariants, run **one** preflight query for all of them at once, then insert the whole set in a
single transaction. A conflict at any step refuses the entire series and returns the list of
offending dates — the alternative, booking what fits, leaves the user with half a series and no
way to reason about it. If `23P01` still fires inside the transaction, the transaction rolls
back completely and one further preflight runs afterwards, outside it, to collect the current
list; PostgreSQL rejects any statement in a failed transaction until it is rolled back, so this
ordering is not optional. There are no loops and at most one retry of the read.

## Consequences

- Overlap is impossible in storage, not merely improbable in code. `tests/api/concurrency.spec.ts`
  fires two identical requests with `Promise.all` and asserts one 201, one 409, and one row.
- The `EXCLUDE` constraint needs `btree_gist`, and it is written by hand in
  `drizzle/0001_booking_exclusion.sql` because Drizzle has no declarative form for it.
- Preflight is about message quality and nothing else. If it were removed, the product would
  still be correct and merely ruder. The reverse is not true.
- Series creation refuses atomically, so a series either exists whole or not at all. The error
  envelope carries `conflicts[]` — `{ officeDate, startAt, title? }` — because "which Tuesdays"
  is the only useful thing to say about a refusal that concerns eight dates.
- The count of occurrences is capped at 2 to 12 (`MAX_SERIES_OCCURRENCES`). One occurrence is an
  ordinary booking; without a ceiling one request inserts arbitrarily many rows and returns a
  conflict list nobody can read.
