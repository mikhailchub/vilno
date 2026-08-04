# Contributing

The project is built in small increments, each one a working state. This file describes how
commits in that history are written.

## Commit shape

```
<type>(<scope>): <subject>

Changes:
- what changed, in the imperative
- one bullet per meaningful change

Verification:
- the exact command that was run (if path is specified - only relative)
- one bullet per check

Co-Authored-By: Name <email@example.com>
```

The blank line after the subject is not optional. Without it git treats everything up to the
first blank line as the subject, and `git log --oneline` prints the entire message on one line.

The trailer appears only when the commit actually had a co-author either a human or an agent (with significant contribution), in exactly that casing. Solo commits end after the last section.

## Rules

| Field             | Rule                                                                              |
| ----------------- | --------------------------------------------------------------------------------- |
| `type`            | `feat` `fix` `chore` `docs` `test` `refactor` `perf` `build` `ci`                 |
| `scope`           | one of the module names below; omitted only for `chore` and `docs`                |
| `subject`         | imperative, lower case after the colon, no trailing period, at most 72 characters |
| `Changes:`        | always present, at least one bullet                                               |
| `Verification:`   | present for `feat`, `fix` and `test`                                              |
| bullets           | start with `- `, may wrap onto indented lines, no trailing period                 |
| `Co-Authored-By:` | only when there was a co-author; exact casing                                     |

Scopes:

```
api  auth  bonus  bookings  ci  contracts  db  deps  docker  domain  e2e
env  health  i18n  lint  my-bookings  rooms  schedule  seed  time  ui
```

The list is closed on purpose. An open one drifts — `feat(web)` and `feat(ui)` start to mean the
same thing and the history stops being groupable by area.

Bullets are imperative and start lower case, except where the first word is a proper noun or an
acronym: `PostgreSQL`, `URL`, `DST`.

## Verification

Each increment ends with a gate — the commands that have to pass before it is considered done.
`Verification:` lists exactly those commands, so the history shows which checks backed each step
without anyone having to open CI. Only commands that were actually run belong there.

## History

The history is not rewritten after the fact. Commits are written in the order the work happened,
each one buildable on its own, and `fixup!` / `squash!` commits are not used.
