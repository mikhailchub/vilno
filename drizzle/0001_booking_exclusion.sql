-- The one guarantee that cannot live in application code: two bookings never overlap in
-- the same room, whatever two concurrent requests do between their conflict check and
-- their INSERT (§7).
--
-- Half-open '[)' matches overlaps() in src/domain/overlap.ts, so 10:00-11:00 and
-- 11:00-12:00 touch without conflicting — in the database exactly as in the domain.
--
-- A violation raises SQLSTATE 23P01 and the service maps it to the same SLOT_TAKEN 409 the
-- pre-flight check returns, so the client cannot tell the race path from the ordinary one.
-- Drizzle has no declarative form for EXCLUDE, which is why this file is written by hand.
ALTER TABLE bookings
  ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&);
