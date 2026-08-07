# 10. Bonus scope, sequencing, and the regression gate

**Status:** accepted

## Context

The brief lists eight optional extras alongside the required behaviour. They are worth marks,
and they are worth strictly fewer marks than the required behaviour they can break. A bonus that
breaks a must-have costs several times what it earns, and it costs it in the part of the
assessment that is hardest to recover.

The extras also differ enormously in what they cost. Race protection is nearly free once the
exclusion constraint exists. Weekly recurring bookings touch the data model, the creation path,
the cancellation path, the grid, and both dictionaries.

## Options

1. **Build the bonuses alongside the core.** Attractive because some of them share code with
   what is being written anyway, and it makes "is the core done?" unanswerable.
2. **Build the core first, then bonuses by descending return, each on its own branch behind a
   full regression run.** Slower to start a bonus, and every bonus is revertible.
3. **Pick two or three bonuses and skip the rest.** Leaves marks on the table if there is time.

## Decision

The core comes first and completely. Bonuses start only once every level of the test suite is
green and the cold start has been rehearsed. They are then taken in descending order of return
per unit of risk, and the stopping rule is written down in advance: if time runs short, the list
is cut from the bottom, never from the core.

Each bonus lives on its own branch and merges only after a **full** regression gate: lint plus
the four guard scripts, the unit suite, the API suite, the complete end-to-end route, and a cold
start rehearsal. One branch per bonus is what makes `git revert` a single commit rather than an
archaeology exercise.

Three of the eight fall out of decisions already made rather than being built as features:
one-command Docker is the topology of ADR-7, race protection is the exclusion constraint of
ADR-4, and the capacity filter is one query parameter on a list that already exists. The
mobile scenario is a property of the interface work rather than a separate feature. That leaves
four that are genuinely built: the API integration suite, development-mode email confirmation,
end-of-booking notifications, and weekly recurring bookings — taken in that order, with the
riskiest last.

Two constraints shaped the last three specifically:

- **Email confirmation must not create a dead end.** The confirmation link is rendered in the
  interface as well as logged, seeded users are already confirmed, and an unconfirmed user stays
  signed in and can read the schedule — only creating a booking is refused, with
  `EMAIL_NOT_VERIFIED`. `EMAIL_VERIFICATION=off` removes the feature entirely.
- **Notifications must work without a scheduler.** A polled endpoint evaluates the condition
  against current database state and inserts with `ON CONFLICT DO NOTHING RETURNING`. The unique
  index guarantees exactly one **row**; `RETURNING` guarantees exactly one **display**, because
  only newly inserted rows become toasts. Confusing those two is how a notification becomes a
  toast every twenty-five seconds forever.

## Consequences

- The core was never in an unknown state while a bonus was in progress, and each bonus merge is
  backed by a recorded run of the whole gate.
- All eight are present. The feature-status table in the README is the honest inventory,
  including where a bonus is deliberately narrower than it could be.
- The gate is expensive to run and was run anyway. It earned that during the recurring-bookings
  work, where the API suite found 36 orphaned series rows that nothing in the product would ever
  have shown.
- The regression gate is meant to be run **unsympathetically** towards the bonus that just
  landed. That is easier for a session that did not write it, which is why the branch order and
  the gate are recorded here rather than in anyone's memory.
