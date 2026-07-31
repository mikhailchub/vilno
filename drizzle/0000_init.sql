-- Core schema: the three tables the required feature set needs. Bonus tables (series,
-- notifications, verification tokens) arrive in 0002 together with the features that use
-- them, so a reviewer running only the core path never gets objects nothing writes to.
--
-- The SQL is hand-written rather than generated: part of this schema — the gist exclusion
-- constraint in 0001 — has no declarative Drizzle form, and half-generated migrations are
-- harder to read than fully written ones. src/server/db/schema.ts mirrors the columns for
-- the query builder, and tests/unit/db-schema.test.ts keeps the two from drifting apart.

-- btree_gist lets an exclusion constraint mix equality on room_id with range overlap;
-- pgcrypto provides gen_random_uuid() for the primary keys.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pgcrypto;
--> statement-breakpoint
CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name              text NOT NULL,
  -- Only the normalised form is ever stored, so a duplicate cannot hide behind casing.
  email             text NOT NULL,
  password_hash     text NOT NULL,
  email_verified_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_name_len   CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  CONSTRAINT users_email_norm CHECK (email = lower(btrim(email)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX users_email_key ON users (email);
--> statement-breakpoint
CREATE TABLE rooms (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Stable key for the idempotent seed: names are translated, slugs are not.
  slug       text NOT NULL UNIQUE,
  name_en    text NOT NULL,
  name_uk    text NOT NULL,
  floor      integer NOT NULL,
  capacity   integer NOT NULL CHECK (capacity > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- What the database checks here is cheap and zone-independent: ordering, duration, title
-- length. Slot alignment and working hours are office-calendar facts, and every function
-- that splits a timestamptz into calendar parts is STABLE rather than IMMUTABLE, so they
-- cannot live in a CHECK. They live in src/domain instead (ADR-3).
CREATE TABLE bookings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id    uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      text NOT NULL,
  start_at   timestamptz NOT NULL,
  end_at     timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookings_time_order CHECK (end_at > start_at),
  CONSTRAINT bookings_title_len  CHECK (length(btrim(title)) BETWEEN 1 AND 100),
  CONSTRAINT bookings_duration   CHECK (end_at - start_at BETWEEN interval '30 minutes'
                                                             AND interval '4 hours')
);
--> statement-breakpoint
-- One index per read path: the weekly grid asks by room and start, the "my bookings"
-- sections split on end_at so a booking happening right now still counts as upcoming.
CREATE INDEX bookings_room_start_idx ON bookings (room_id, start_at);
--> statement-breakpoint
CREATE INDEX bookings_user_end_idx ON bookings (user_id, end_at);
