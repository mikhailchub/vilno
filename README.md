_English · [Українською](README.uk.md)_

# Vilno

Meeting room booking for a small office: open a room, look at the week, take a free slot.

![The weekly schedule for one room](docs/schedule.png)

## What this is

An internal tool for reserving the office meeting rooms. Everyone sees the same weekly schedule,
knows which half-hour blocks are taken and by whom, and can book any free block inside office
hours. You can cancel what you booked. You cannot touch anyone else's booking — not from the
interface, and not by calling the API directly.

The interesting part is not the CRUD around it. Two bookings for one room must never overlap,
and touching bookings must not count as a conflict: 10:00–11:00 and 11:00–12:00 are two valid
reservations, not a collision. Office hours are fixed in the office timezone, while everyone
reads the schedule in their own. And when two people book the same slot in the same second,
exactly one reservation is made.

## Quick start

One command, from a fresh clone:

```bash
cp .env.example .env && docker compose up -d --build --wait
```

`--wait` blocks until the database is healthy, the migrations and the seed have finished, and
the application answers its health check, so the command reports readiness itself. The first
build takes a couple of minutes; later ones are much faster.

Then open **http://localhost:3000** and sign in as either of the seeded users:

| Name               | Email                 | Password               |
| ------------------ | --------------------- | ---------------------- |
| Odysseus of Ithaca | `odysseus@vilno.test` | `wine-dark-sea-2026`   |
| Penelope of Ithaca | `penelope@vilno.test` | `faithful-weaver-2026` |

Both are already confirmed, so the documented path never stops at a confirmation wall. To stop
everything: `docker compose down`. To stop it and throw the data away: `docker compose down -v`.

If port 3000 is taken on your machine, change `WEB_PORT` in `.env` and use that port instead.

## Running without Docker

You need Node 20.11 or newer and a PostgreSQL 16 you can reach.

```bash
cp .env.local.example .env.local     # point DATABASE_URL at your own PostgreSQL
npm ci
DATABASE_URL=postgres://vilno:vilno@localhost:5432/vilno npm run db:setup
npm run build && npm start
```

The application is then on http://localhost:3000.

`db:setup` — migrations followed by the seed — takes `DATABASE_URL` from the process
environment rather than from the file: Next.js loads `.env.local` when it starts the server, but
the migration script is a plain Node process and nothing loads it for that. Use the same value
you put in the file.

`.env.local.example` is a separate file on purpose: it carries a `DATABASE_URL`, and
`.env.example` deliberately does not — the in-network URL for the Docker path lives in
`compose.yaml`, where only containers read it.

## Demo data

The seed creates six rooms, the two users above, and forty-odd bookings arranged around
**today**: a touching pair, both users' bookings in one room, a weekly series, next week's
meetings, and thirty in the past, split between the two accounts, so the pagination has
something to paginate. One more is added while an office day is under way, so the current-time
line has something beside it; outside office hours the seed skips it and says so in its log.

It is idempotent. Rooms and users are upserted; demo bookings are only created when the seeded
users have none, so a second `up` neither duplicates anything nor deletes what you made.

Because the demo bookings are written relative to the day they were seeded, they age. A week
later, "this week" in the grid is last week. To rebuild them around today:

```bash
docker compose run --rm migrate npm run db:seed:reset
```

That deletes the bookings of the two seeded users and writes a fresh set. An account you
registered yourself keeps everything.

The PostgreSQL port is not published — nothing on the documented path needs it, and a published
5432 collides with a locally installed PostgreSQL. Either use `psql` inside the container:

```bash
docker compose exec db psql -U vilno -d vilno
```

or publish the port by copying the example override, which Compose picks up automatically:

```bash
cp compose.override.yaml.example compose.override.yaml && docker compose up -d
```

## Environment

Every value in `.env.example` works for the Docker path unedited.

| Variable                | What it does                                                                              | Default                  |
| ----------------------- | ----------------------------------------------------------------------------------------- | ------------------------ |
| `WEB_PORT`              | Host port the application is published on. Change it if 3000 is taken.                    | `3000`                   |
| `POSTGRES_USER`         | Database user, created on first start.                                                    | `vilno`                  |
| `POSTGRES_PASSWORD`     | Database password.                                                                        | `vilno`                  |
| `POSTGRES_DB`           | Database name.                                                                            | `vilno`                  |
| `SESSION_SECRET`        | HMAC key for the session cookie. At least 32 characters. Change it for anything real.     | `dev-secret-change-me-…` |
| `COOKIE_SECURE`         | `secure` flag on the session cookie. **Behind HTTPS set this to `true`.**                 | `false`                  |
| `OFFICE_TZ`             | The zone office hours are defined in. Any IANA name.                                      | `Europe/Kyiv`            |
| `NOTIFY_BEFORE_MINUTES` | How long before a booking ends the end-of-booking notification may fire.                  | `10`                     |
| `EMAIL_VERIFICATION`    | `dev` shows the confirmation link in the interface; `off` disables confirmation entirely. | `dev`                    |
| `DEFAULT_LOCALE`        | Language used when the browser asks for neither English nor Ukrainian.                    | `en`                     |

`DATABASE_URL` is absent from `.env.example` by design; it belongs to `compose.yaml` for the
Docker path and to `.env.local.example` for the path without it. `DB_PORT` only exists in
`compose.override.yaml.example`.

The application validates all of these at startup and refuses to boot with a sentence naming the
offending variable, for example `SESSION_SECRET must be at least 32 characters, got 12`.

## Feature status

Required behaviour:

| Feature                                                         | Status |
| --------------------------------------------------------------- | ------ |
| Registration, sign-in, sign-out, session that survives a reload | Done   |
| Rooms from a seed, office hours 09:00–19:00 in the office zone  | Done   |
| Weekly grid, half-hour slots, busy slots with title and author  | Done   |
| Times shown in the reader's zone, office zone labelled          | Done   |
| Creating a booking with every invariant checked on the server   | Done   |
| Readable errors, next to the field where there is one           | Done   |
| Cancelling your own booking, and only your own                  | Done   |
| My bookings: upcoming and past, past paginated                  | Done   |

Bonuses:

| #   | Bonus                                      | Status | Note                                                     |
| --- | ------------------------------------------ | ------ | -------------------------------------------------------- |
| 1   | Docker Compose, one command                | Done   | `up -d --build --wait`, no profiles, no flags            |
| 2   | Protection against the double-booking race | Done   | Database exclusion constraint; see below                 |
| 3   | Filter rooms by capacity                   | Done   | In the room rail and on `GET /api/rooms?minCapacity=`    |
| 4   | API integration tests                      | Done   | `npm run test:api`, against a real database              |
| 5   | Mobile-friendly scenario                   | Done   | Day view under 640px, verified at 390px with no overflow |
| 6   | Email confirmation                         | Done   | Development mode: the link is shown in the interface     |
| 7   | Notification before a booking ends         | Done   | In-app, while a tab is open; no scheduler and no worker  |
| 8   | Weekly recurring bookings                  | Done   | 2 to 12 occurrences, all-or-nothing                      |

## How the overlap check works

An interval is half-open: `[start, end)`. A booking owns its start instant and every instant up
to but not including its end. Two intervals overlap when `a.start < b.end && b.start < a.end`,
which makes 10:00–11:00 and 11:00–12:00 neighbours rather than a conflict — the first one has
already let go of 11:00 when the second one takes it.

That sentence exists in exactly three places, and they say the same thing:

- `overlaps()` in `src/domain/overlap.ts`, the one function the unit tests exercise;
- the SQL predicate that looks for conflicts, `start_at < :end AND end_at > :start`, which runs
  against the index `bookings_room_start_idx (room_id, start_at)` and never scans the table;
- the range bound `'[)'` inside the database constraint below.

Conflicts are found by a query, never by loading a room's bookings and filtering them in
JavaScript. The last line of defence is not a query at all:

```sql
ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&);
```

PostgreSQL will not store two overlapping rows for one room, whatever the application asks it
to do. An overlap is not unlikely here; it is unrepresentable.

## How time is stored

Every instant in the database is `timestamptz`, which PostgreSQL keeps in UTC. Nothing stores a
local time, and nothing stores an offset.

Office hours are 09:00 to 19:00 **in the office zone**, which is `OFFICE_TZ`. The reader sees
the schedule in **their own** zone. Those two facts pull the grid in different directions, so
the axes are pinned to the office: columns are office calendar days, rows are office half
hours. The twenty bookable ones, 09:00 to 19:00, are drawn inside a wider 07:00–21:00 frame so
the window has daylight around it to sit in. That bookable window is 20 rows by 7 columns at any
offset — only the labels move. A cell that lands on a different date for the reader is badged
`+1` or `−1`, and the column header shows the range.

Conversion happens at the two edges and nowhere in between. Going in: the form sends ISO
instants, and the server checks alignment, duration and working hours by converting each
instant into office-local wall time. Coming out: the server sends instants, and each label is
formatted in the reader's zone. All of it goes through Luxon inside `src/domain/time/`, which is
the only module allowed to construct a date at all — an ESLint rule and `scripts/guard-time.mjs`
reject `new Date(...)` and `Date.now()` everywhere else.

Daylight saving never changes the shape of the grid. The office zone shifts its clocks at 03:00,
outside the working window, so an office day never gains or loses a bookable half hour. What
does move is the UTC projection, so the working window is computed per office date rather than
once per week. When the office zone and the reader's zone switch on different dates — a
two-to-three-week window each spring and autumn — the affected column headers carry their
offset explicitly rather than quietly meaning something else.

Server-side rendering has no way to know the browser's zone: there is no request header carrying
it. So the zone is resolved read-only, in this order: `?tz=` in the query, then the `tz` cookie,
then nothing. "Nothing" is the first visit, and it renders the grid skeleton — never a time in
the wrong zone. The client then reads `Intl.DateTimeFormat().resolvedOptions().timeZone` after
hydration, writes the cookie and refreshes once. Because that runs after hydration, a hydration
mismatch is impossible; because the first frame shows no time at all, there is nothing to flash.
The cost is one extra round trip, on the very first visit only. A `?tz=` in the URL skips even
that, which is why the demo route below uses it.

## The race between two people booking one slot

Two people book the same slot in the same second. Both requests look for a conflict, both find
none — neither one's row exists yet — and both proceed to insert. No amount of care in
application code closes that window, because the window is between the check and the write.

So the check is not what protects the slot. The exclusion constraint above is. Both inserts
reach the database, exactly one is accepted, and the other comes back as SQLSTATE `23P01`, which
the service maps to the same `SLOT_TAKEN` / 409 that a politely detected conflict produces. The
loser sees "This slot is already booked" and cannot tell which path produced it, which is right:
from where they stand, the two situations are the same situation.

The pre-check earns its place by making the common case a readable message instead of a
constraint violation. It is responsible for the wording; the constraint is responsible for the
truth. Neither depends on the other, and no transaction is involved — one constraint on one
statement is the whole guarantee.

`tests/api/concurrency.spec.ts` fires two identical requests with `Promise.all` and asserts one
201, one 409, and exactly one row in the table.

A weekly series is the same rule applied to up to twelve rows at once, with one addition: it is
all-or-nothing. Every occurrence is checked in a single preflight query, the whole set is
inserted in one transaction, and any conflict refuses the entire series and answers with the
list of dates that were taken. Nobody ends up owning half a series.

## Demo route, about ten minutes

Assumes the quick start above, and that you are at http://localhost:3000.

1. **Sign in** as `odysseus@vilno.test` / `wine-dark-sea-2026`. You land on the schedule for the
   first room, Ithaca, on the current week.

2. **Read the grid.** Monday has two bookings that touch: _Council before departure_ 10:00–11:00
   is yours and drawn in the accent colour, _The loom after council_ 11:00–12:00 is Penelope's
   and drawn muted. Those are office times; outside `OFFICE_TZ` your axis shows the same pair
   shifted, still touching. They share one boundary and neither is a conflict. Today's column is
   highlighted, and if the office day is under way there is a red line at the current time.
   Weekend columns with nothing in them collapse to a strip of date.

3. **Move around.** The arrows step a week at a time; _This week_ comes back. The week is in the
   URL as `?week=YYYY-Www`, so any week is linkable.

4. **Filter by capacity.** In the room rail, set _Seats_ to `≥ 10`. The list narrows to Scheria,
   Hades and Troy, and says how many of how many rooms match.

5. **Book something.** Click any free slot: the dialog opens with the room, date and time filled
   in. Give it a title and press _Create booking_. A toast confirms it and the booking appears
   in the grid with no reload. Try clicking a taken slot instead — the refusal names the reason.

6. **Book a series.** Click a free slot, tick _Repeat weekly_, leave _Times_ at 4. The summary
   line shows the weekday and the first and last dates, and the button says _Book 4 times_. If
   any of those four dates is already taken, nothing is booked at all and the error lists the
   dates that blocked it. Series occurrences carry a repeat glyph and a "3 of 8" tag.

7. **Look from Tokyo.** Append `?tz=Asia/Tokyo` to the room URL. The same bookings in the same
   cells, but the axis now runs from 13:00, the office window starts at 15:00, and the late
   rows are labelled past midnight and badged `+1` because they fall on the reader's next day.
   The banner above the grid still names the office zone and its hours. Try
   `?tz=America/Los_Angeles` for the shift in the other direction. The choice sticks as you
   navigate, because the client stores it.

8. **Switch language.** _Українська_ in the header. Every screen, including the room names, the
   weekday names and the error texts. Nothing falls back to a raw key.

9. **My bookings.** _Upcoming_ and _Past_. The past section holds twenty seeded rows for this
   account and shows ten at a time, so the _Load more_ button and the cursor pagination behind
   it are visible immediately. Click any row and you land on the grid of that room, on that
   week.

10. **Cancel.** On the grid, click one of your own bookings. The dialog shows both your time and
    office time, and asks for confirmation. Confirm: toast, and the block disappears without a
    reload. For a series occurrence the dialog also offers _This one_ or _This and the N after
    it_.

11. **Prove ownership over the API.** Sign in as Penelope with `curl`, list her bookings, then
    try to cancel one of them as Odysseus:

    ```bash
    curl -s -c penelope.cookies -X POST http://localhost:3000/api/auth/login \
      -H 'Content-Type: application/json' \
      -d '{"email":"penelope@vilno.test","password":"faithful-weaver-2026"}' > /dev/null

    curl -s -b penelope.cookies 'http://localhost:3000/api/me/bookings?scope=upcoming'
    # copy the "id" of any booking from the JSON

    curl -s -c odysseus.cookies -X POST http://localhost:3000/api/auth/login \
      -H 'Content-Type: application/json' \
      -d '{"email":"odysseus@vilno.test","password":"wine-dark-sea-2026"}' > /dev/null

    curl -i -s -b odysseus.cookies -X DELETE http://localhost:3000/api/bookings/<paste-id-here>
    ```

    The last call answers `403` with `{"error":{"code":"FORBIDDEN",…}}` and Penelope's booking is
    still there. Ownership is part of the `DELETE` statement itself, not a check in front of it.
    Clean up the two cookie jars afterwards: `rm penelope.cookies odysseus.cookies`.

12. **Register, and confirm.** Sign out, register a new account. You are signed in immediately —
    no dead end — and a band at the top carries the confirmation link, because
    `EMAIL_VERIFICATION=dev` puts it on screen instead of in an inbox. Until you click it, the
    schedule is fully readable and only booking is refused. The band can also send a fresh link,
    at most one a minute.

13. **See a notification.** This one needs a wider horizon than the ten-minute default, because
    a booking cannot start in the past and cannot be shorter than half an hour. Set
    `NOTIFY_BEFORE_MINUTES=20160` in `.env` and run `docker compose up -d --build --wait` again.
    Then book two touching slots in one room — 10:00–10:30 and 10:30–11:00 on a day later this
    week will do — and keep the tab in front: within twenty-five seconds the bell says the first
    booking is ending and the room is taken next. Cancel either of the two and the notification
    is gone: the row references both and cascades. Set the value back to `10` afterwards.

    The seed writes such a pair by itself, but only when it runs during an office working day —
    if it did not, it says so in `docker compose logs migrate`, and the two slots above are how
    you make one. The tab has to stay in front, because a hidden tab stops polling.

## Tests

The Docker path needs nothing installed on the host, but the test commands are run from the host,
so they need the dependencies first:

```bash
npm ci
npx playwright install chromium   # only for test:e2e
```

```bash
npm test              # unit — no database, no Docker
npm run test:api      # integration against a real database
npm run test:e2e      # Playwright, against a production build
```

`npm test` is the one the specification asks to be runnable on its own, and it is: the domain
layer has no database and no React in it.

`test:api` and `test:e2e` need a running application. Against the Compose stack, point them at
it: `TEST_BASE_URL=http://localhost:3000 npm run test:api`. CI runs all three, plus `typecheck`,
`lint` — which carries four guard scripts — `format:check` and `build`.

## Known limitations

- **The image is bigger than it needs to be.** One stage with full `node_modules`, because the
  migration service runs `tsx` and the Drizzle migrator from the same image and
  `output: 'standalone'` would prune exactly those. A separate tools stage is the way out if
  the size ever matters.
- **`COOKIE_SECURE` defaults to `false`,** because the documented path is plain HTTP on
  localhost, where a secure cookie silently breaks sign-in. Behind HTTPS you must set it to
  `true` yourself.
- **Sessions do not slide.** Seven days from sign-in, then sign in again. There is no session
  table, so there is also no way to revoke one early.
- **Notifications need an open tab.** There is no scheduler and no worker: an open tab polls
  every twenty-five seconds, and the condition is evaluated against current database state. The
  specification asks for an in-app notification, and this is one.
- **Demo data ages.** It is written relative to the day it was seeded. `db:seed:reset` above
  rebuilds it around today.
- **Confirmation tokens are stored as written, and never pruned.** That is what makes the link
  redrawable on screen, which is the whole point of the development mode; it is also why this is
  a development feature and why `EMAIL_VERIFICATION=off` removes it completely.
- **`/api/health` answers for the process, not the database.** Compose ordering already
  guarantees the migrations finished before the application starts, and the check only has to
  say that the server is serving.
- **Panels do not sync across tabs.** Two tabs open on the same account will not see each
  other's cancellations until one of them navigates or refreshes.
- **`npm audit` is not clean.** Three high advisories reach the tree through Next.js's own
  `postcss` and `sharp`; the only fix npm offers is Next.js 16, a major upgrade that was not
  taken this close to the freeze. Neither package is on a request path here — `postcss` runs at
  build time and `sharp` behind image optimisation, which this application does not use.

## Verified

Verified on 2026-08-07 from a fresh `git clone` into an empty directory: macOS 26.5.1
(Darwin 25.5.0, arm64), Docker 29.4.0, Docker Compose v5.1.2, Node 20.19.2 on the host and Node
22.23.2 inside the image.

`cp .env.example .env && docker compose up -d --build --wait` returned 0 on the first try, with
nothing else copied, edited or installed. The health endpoint answered 200, the seed reported six
rooms, two users and forty-four bookings, both accounts signed in, the current week's demo
bookings were in the grid, and creating and cancelling a booking each worked from the browser
without a reload. `?tz=Asia/Tokyo` moved the axis to 13:00 and the office window to 15:00; the
language switch left no raw key on screen in either direction; the browser console stayed empty
throughout.

Also run from that clone, each exactly as documented above: the `curl` ownership recipe (403, and
Penelope's booking still hers), `docker compose run --rm migrate npm run db:seed:reset`, the
`compose.override.yaml` route to the database port with `DATABASE_URL=… npm run db:setup` from
the host, `docker compose build --no-cache` for an image built from nothing, and `docker compose
down -v` followed by the one command again — same six rooms, two users, forty-four bookings.
`npm ci` then `npm test` (272), `npm run test:api` (97 passed, 8 skipped at the default
`NOTIFY_BEFORE_MINUTES`, and 105 passed with it widened to 20160), `npm run test:e2e` (10),
`typecheck`, `lint` with its four guards, `format:check`. On the widened stack the notification
was also walked by hand: a booking touching another one produced exactly one poll item, the next
poll produced none, and cancelling the booking took the row with it. Afterwards `git status` was
empty and `git clean -xdn` listed only `.env`, `node_modules/`, `test-results/` and
`tsconfig.tsbuildinfo`.

## More

- [CONTRIBUTING.md](CONTRIBUTING.md) — how commits in this history are written.
- [docs/adr/](docs/adr/) — ten architecture decision records: why this stack, where the
  transport boundary runs, how time is modelled, how overlap and the race are prevented, how
  sessions work, why cancelling is a hard delete, how the image and environment are put
  together, how pagination works, why the dictionaries are hand-written, and how the bonuses
  were sequenced.

---

<sub><em>vilno</em> — «вільно»: free, as in a free slot.</sub>
