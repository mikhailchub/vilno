# Vilno

Meeting room booking for a small office: open a room, look at the week, take a free slot.

## What this is

An internal tool for reserving the office meeting rooms. Everyone sees the same weekly schedule,
knows which half-hour blocks are taken and by whom, and can book any free block inside office
hours. You can cancel what you booked. You cannot touch anyone else's booking — not from the
interface, and not by calling the API directly.

The interesting part is not the CRUD around it. Two bookings for one room must never overlap,
and touching bookings must not count as a conflict: 10:00–11:00 and 11:00–12:00 are two valid
reservations, not a collision. Office hours are fixed in the office timezone, while everyone
reads the schedule in their own. And when two people press _Book_ on the same slot in the same
second, exactly one reservation is done.

## Stack

|             |                             |
| ----------- | --------------------------- |
| Language    | TypeScript                  |
| Application | Next.js (App Router), React |
| Database    | PostgreSQL                  |
| Data access | Drizzle ORM                 |
| Tests       | Vitest, Playwright          |
| Running it  | Docker Compose              |

PostgreSQL is a deliberate pick rather than a default one. Its `EXCLUDE` constraint makes
overlapping bookings impossible in storage, so the race between two simultaneous requests is
settled by the database instead of by hopeful application code.

## Status

Early — the repository is being built in small increments and this file grows with it.

- [ ] Skeleton, CI, and a one-command Docker start
- [ ] Domain rules and the timezone module
- [ ] Registration, login, sessions
- [ ] Rooms and demo data
- [ ] Weekly schedule grid
- [ ] Creating a booking
- [ ] Cancelling a booking
- [ ] My bookings
- [ ] Interface polish and localisation
- [ ] Full test suite

Setup steps, test credentials, and a short walkthrough arrive with the first milestone. There is
nothing to run yet.

How commits in this history are written: [CONTRIBUTING.md](CONTRIBUTING.md).

---

<sub><em>vilno</em> — «вільно»: free, as in a free slot.</sub>
