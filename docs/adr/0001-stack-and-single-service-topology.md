# 1. Stack and single-service topology

**Status:** accepted

## Context

The brief allows Node/TypeScript with React on the front and PostgreSQL or MySQL behind it, and
it grades the result partly on how easily a reviewer who has never seen the repository can start
it. That last part pushes back on every extra moving piece: each service in the topology is one
more thing that can be unreachable on somebody else's machine.

The product itself is small — six rooms, a weekly grid, create and cancel — but it has one hard
requirement that is not about the CRUD around it: two bookings for the same room must never
overlap, including when two people press the button in the same second.

## Options

1. **Separate API service and SPA.** An Express or Nest API, a Vite React app, a reverse proxy.
   Conventional, and the boundary between them is explicit. Costs three containers, a CORS
   story, and a base-URL variable that has to be right in every environment.
2. **Next.js App Router as a single service.** Server-rendered pages and route handlers in one
   process, one image, one port.
3. **Express serving a built SPA.** One container, but server rendering of the grid has to be
   written by hand or given up, and giving it up means the first paint of the schedule is a
   spinner.

For storage the choice was narrower: MySQL has no equivalent of PostgreSQL's `EXCLUDE USING
gist`, so preventing overlap in storage would have meant table locks or an advisory-lock
protocol around every insert.

## Decision

Next.js 15 (App Router) and React 19 in **one** application container, PostgreSQL 16 beside it,
nothing else. TypeScript throughout. Drizzle ORM over `node-postgres`, with migrations kept as
plain `.sql` files. Luxon for all time arithmetic, zod for the schemas shared by server and
client, Vitest and Playwright for the two test levels.

Drizzle is picked over a heavier ORM for two specific properties: its migrations are ordinary
SQL, so the GiST exclusion constraint is readable in the file that creates it rather than hidden
behind a DSL, and it has no code-generation step that would have to run inside the Docker build.

## Consequences

- One image serves both the HTML and the JSON API, so there is no internal base URL to
  configure and no second deployment unit. The transport boundary that replaces it is ADR-2.
- PostgreSQL is not a default here but a load-bearing choice: `EXCLUDE USING gist` settles both
  correctness of overlap and the race-protection bonus with one constraint (ADR-4).
- The single service is also the migration runner, which is what forces the image composition
  described in ADR-7 — full `node_modules`, one stage, no `standalone` output.
- Server-rendered pages mean the schedule's first frame already contains the bookings. The cost
  is that the user's time zone is not known during that render; ADR-3 owns it.
