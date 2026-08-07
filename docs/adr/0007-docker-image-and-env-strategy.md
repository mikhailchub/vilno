# 7. Docker, image composition and the environment strategy

**Status:** accepted

## Context

A reviewer clones the repository onto a machine that has never seen it and has to get a working
application with data in it. Everything that stands between the clone and a working screen is
where marks are lost, and last year they were lost exactly there: a `.env.example` that shipped
an internal database URL the reader had to know to edit.

The bonus is phrased as "Docker Compose that brings everything up with **one** command", so two
commands as the documented path devalues the very thing being rewarded.

## Options

1. **`up` plus a separate `migrate` command.** Explicit, and it is two commands.
2. **`up` with migrations in a one-shot service that `web` waits for.** One command, provided
   `--wait` behaves correctly with services that exit.
3. **`up` with migrations in the web container's entrypoint.** One command with no ambiguity
   about `--wait`, but the migration step disappears from the compose file.
4. **Compose profiles.** A hidden dependency on a flag the reader has to be told about.

## Decision

The documented path is exactly:

```bash
git clone <repo> && cd <repo>
cp .env.example .env
docker compose up -d --build --wait
```

Three services: `db`, a one-shot `migrate` that runs migrations and the idempotent seed, and
`web`, which depends on `db: service_healthy` and `migrate: service_completed_successfully`. The
application therefore takes no traffic until the schema and the demo data are in place. `--wait`
blocks until health checks pass and one-shot services finish, so the command reports readiness
itself, which is what reconciles `-d` with wanting to see status. Option 2 was chosen over
option 3 only after checking that `--wait` really does return 0 with an exiting service, because
that behaviour has varied between Compose versions. There are no profiles and no extra flags.

The image is **one stage with full `node_modules`**, copying `src/`, `drizzle/` and `scripts/`.
`output: 'standalone'` is not used: it prunes devDependencies and does not trace `drizzle/` or
`scripts/`, so it would break the migration service specifically. For the same reason `tsx` and
`drizzle-orm` are production dependencies, not development ones — they execute inside the image.

`.env.example` holds only what the reader may want to change: `WEB_PORT`, the three `POSTGRES_*`
values, `SESSION_SECRET`, `COOKIE_SECURE`, `OFFICE_TZ`, `NOTIFY_BEFORE_MINUTES`,
`EMAIL_VERIFICATION`, `DEFAULT_LOCALE`. `DATABASE_URL` is **absent**: the in-network URL lives in
`compose.yaml`, where only containers read it. The path without Docker gets its own
`.env.local.example` with its own `DATABASE_URL`, so the two files never share a value that
would be wrong in the other context. Every value in `.env.example` works unedited.

The Postgres port is **not** published. Nothing on the documented path needs it, and a published
5432 collides with a locally installed Postgres. `compose.override.yaml.example` exists for
anyone who wants `psql` from the host; Compose picks an override up automatically, without
flags, which is why `DB_PORT` also disappears from `.env.example`.

Environment variables are validated at startup by a zod schema in `src/server/env.ts`. A bad
value kills the process with a sentence naming the variable — "SESSION_SECRET must be at least
32 characters, got 12" — rather than a stack trace from wherever it was first read.

## Consequences

- One command, and `docker compose down -v` followed by the same command gives the same clean
  result.
- The image is larger than a standalone build would be. That is the price of the migration
  service living in it, and it is written down in the README's known limitations. A separate
  tools stage is the way out if the size ever matters.
- A port collision is a one-line fix in `.env`, and the README says so next to the URL.
- The seed is idempotent: rooms and users upsert on their natural keys, and demo bookings are
  only created when the seeded users have none, so a second `up` neither duplicates data nor
  destroys what the reviewer made. `npm run db:seed:reset` is the deliberate override, because
  demo data is written relative to the day it was seeded and ages out of the current week.
