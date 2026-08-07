# 5. Session model, cookie flags, CSRF, and argon2id over bcrypt

**Status:** accepted

## Context

The product needs registration, sign-in, sign-out, and a session that survives a page reload. It
does not need administrative revocation, device lists, or "sign out everywhere". Passwords are
specified as 8 to 72 **characters**, and both office languages are in scope, so a Cyrillic
password of 72 characters is a legitimate one.

The documented way to run the application is `http://localhost:3000` over plain HTTP.

## Options for the session

1. **A sessions table with an opaque token.** Revocable, and every request costs a lookup.
   Revocation is not a requirement here.
2. **A signed, `httpOnly` cookie carrying a JWT.** No table, no lookup, survives reloads
   natively. Cannot be revoked before it expires.
3. **A sliding-refresh variant of the above.** Longer effective sessions at the cost of a
   rotation rule that has to be right in three places.

## Options for hashing

1. **bcrypt.** Ubiquitous, and it truncates at 72 **bytes**. A Cyrillic character is two bytes
   in UTF-8, so a 40-character Ukrainian password would be silently cut, and the rule "8 to 72
   characters" would quietly mean something else.
2. **argon2id via `@node-rs/argon2`.** Prebuilt Rust bindings, no `node-gyp` in the Docker
   build, no truncation.

## Decision

A JWT signed with HS256 (`jose`), payload `{ sub, iat, exp }`, expiry seven days, carried in a
cookie named `session` with `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, `maxAge` matching
the expiry, and `secure` taken from the `COOKIE_SECURE` variable. Sliding refresh is left out
deliberately: it is one line of semantics instead of three, and after seven days the reader
signs in again. Signing out overwrites the cookie with `maxAge: 0`.

`COOKIE_SECURE` defaults to `false` and is **not** derived from `NODE_ENV === 'production'`. The
documented path serves plain HTTP, and a secure cookie there fails in the least helpful way
available: the browser accepts the response, drops the cookie, and the reader is bounced back to
the sign-in form with no error to read.

CSRF gets two layers. `SameSite=Lax` already blocks cross-site forms and `fetch`. On top of it,
every non-GET request to the API compares `Origin` against the request host and answers 403
`FORBIDDEN` on a mismatch. A **missing** `Origin` passes: browsers always send it on non-GET, so
its absence means a non-browser client such as `curl` or the project's own API suite, and
letting it through weakens nothing. The check is implemented once, in
`src/server/http/handler.ts`.

Passwords are hashed with argon2id, with no fallback of any kind. If the bindings do not load
inside the image, that is a blocker to fix, not a reason to weaken the password rule;
`npm run check:argon2` proves them from inside the image, using a Cyrillic password on purpose.

Reading is authenticated too. Only `POST /api/auth/register`, `POST /api/auth/login`,
`POST /api/auth/verify` and `GET /api/health` are public. The schedule returns meeting titles and
the names of the people who booked them — internal company data. "Everyone can see busy slots"
means every user of the application, not the anonymous internet. Pages under `(app)/**` are
guarded by `requireUser()` in a layout server component that redirects to `/login?next=...`, so
there is exactly one authentication path and no duplicate of it in middleware.

## Consequences

- No session table, no cleanup job, and a reload keeps the reader signed in.
- A session cannot be revoked early. Accepted: nothing in scope asks for it.
- Behind HTTPS, `COOKIE_SECURE=true` has to be set by hand. It is a row in the README's
  environment table and a line in its known limitations.
- The 8-to-72 rule is enforced in characters, and a unit test pins 72 Cyrillic characters as
  valid precisely so nobody swaps in bcrypt later without noticing what it changes.
