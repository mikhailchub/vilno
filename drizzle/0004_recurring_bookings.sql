-- Bonus 8: weekly recurring bookings (§14, no. 8). A series is a materialised set of
-- ordinary bookings plus one row saying what they were asked for.
--
-- The anchor is an office calendar date and two office wall-clock minutes, never an instant.
-- That is the whole reason the table exists: occurrence k is first_office_date + 7k days at
-- the same wall time, so "every Tuesday at 10:00" stays 10:00 across a daylight-saving
-- change, while the instants stored on the bookings themselves move by an hour.
--
-- office_weekday is deliberately absent — it follows from first_office_date, and two copies
-- of one fact drift apart eventually.
CREATE TABLE booking_series (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id           uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  title             text NOT NULL,
  first_office_date date NOT NULL,
  -- Minutes after office midnight: 600 is 10:00. Bounded by the same rules the bookings
  -- carry, so nothing here can describe a series the product would refuse to create.
  office_start_min  smallint NOT NULL,
  office_end_min    smallint NOT NULL,
  -- One occurrence is an ordinary booking and needs no series; without a ceiling a single
  -- request inserts arbitrarily many rows and answers with an unreadable list of conflicts.
  occurrences       smallint NOT NULL CHECK (occurrences BETWEEN 2 AND 12),
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT series_time_order CHECK (office_end_min > office_start_min)
);
--> statement-breakpoint
-- The cascade is what makes cancelling a whole series safe to express as one DELETE against
-- bookings: the series row is never the thing that keeps an occurrence alive, and dropping
-- the series takes its remaining occurrences with it rather than orphaning them.
--
-- It only runs that way round, so the other direction is the service's job: cancelling the
-- last occurrence of a series drops the series row too (services/bookings.ts). A foreign key
-- cannot express "delete the parent when the last child goes", and a series nothing points
-- at is unreachable by every query the product makes.
ALTER TABLE bookings
  ADD COLUMN series_id uuid REFERENCES booking_series(id) ON DELETE CASCADE;
--> statement-breakpoint
-- Partial, because most bookings are not part of anything: the two questions asked of a
-- series are "which occurrences come after this one" and "which of them are still ahead",
-- and both are one range scan here.
CREATE INDEX bookings_series_start_idx ON bookings (series_id, start_at)
  WHERE series_id IS NOT NULL;
