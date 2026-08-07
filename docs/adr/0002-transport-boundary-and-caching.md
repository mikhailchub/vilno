# 2. One transport boundary, and the caching that follows from it

**Status:** accepted

## Context

In a Next.js application the same business operation can be reached three ways: a server
component rendering a page, a route handler answering `fetch`, and a server action invoked from
a form. Left unattended, all three grow their own copy of "who is the actor" and "is this slot
free", and they drift.

The failure this decision is written against is concrete. A server component that fetches its
own application over HTTP needs a base URL. Inside a container that URL is not what it is on a
developer's machine, and the request either resolves to the wrong place or to nothing at all.
The symptom appears only in the container, only in production mode, and only in the rendered
page — which is exactly where a test suite without a browser does not look.

## Options

1. **Server components call the API over HTTP.** Uniform — one way in for everybody — but it
   introduces the internal base URL, an extra network hop per render, and duplicated session
   parsing.
2. **Server components call services directly; route handlers call the same services.** Two
   entry points, one implementation.
3. **Server actions as the mutation path.** Ergonomic from forms, but a third route to the same
   services, and mutations become hard to exercise from an HTTP integration test.

## Decision

`src/server/services/*` is the only place with business logic and database access. Server
components import those functions directly. Route handlers under `src/app/api/**` import the
same functions and add nothing but parsing, `requireUser()`, the origin check, and error
mapping. Server actions are not used; browser mutations go through `fetch` to a route handler
and then `router.refresh()`.

Services take the actor as an explicit argument (`create(actor, input)`) instead of reading the
session themselves, so they do not depend on the transport and can be tested without HTTP.

Two mechanical guards hold the line: every module in `src/server/**` starts with
`import 'server-only'`, so importing it from a client component fails the build rather than
leaking database code into the bundle; and `scripts/guard-no-self-http.mjs` rejects any `fetch`
of the application's own origin from server code.

Caching is then pinned explicitly rather than inferred. Protected pages and every route handler
set `dynamic = 'force-dynamic'` and `revalidate = 0`; responses carrying user data send
`Cache-Control: no-store`; the only caching in the codebase is `React.cache()` around session
reading, whose scope is a single request. The schedule is deliberately **not** wrapped in its
own `<Suspense>` boundary: a `router.refresh()` payload that lands after React has begun
rendering suspends on that boundary and is never retried, which was measured as a six-second
delay before a newly created booking appeared.

## Consequences

- `API_INTERNAL_URL` and `NEXT_PUBLIC_API_URL` do not exist as variables, so they cannot be
  wrong.
- Coverage splits cleanly: route handlers are covered by the API suite, the server-component
  path by Playwright. Both end in the same service function.
- `fetch` is never used on the server, so the Next.js data cache is never involved and Drizzle
  queries are never cached by the framework.
- A rule to keep in review: an `if` about working hours inside a route handler is a defect, not
  a shortcut.
