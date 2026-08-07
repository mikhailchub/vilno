-- Bonus 7: end-of-booking notifications (§14, no. 7). One row per (booking, next booking),
-- written by the poll and by nothing else.
--
-- The two guarantees the spec asks for are not in the code; they are here.
--
-- "Exactly once" is notifications_once: two tabs polling at the same instant race on the
-- unique index, one INSERT wins and the other is dropped by ON CONFLICT DO NOTHING. That
-- settles the row. Showing it once is a separate question, settled by RETURNING: the poll
-- turns only the rows it just inserted into toasts, never the unread list.
--
-- "Never after a cancellation" is the pair of ON DELETE CASCADE references. Cancelling is a
-- physical DELETE (§4), so a notification whose booking — either one of the two — has gone
-- goes with it, in the same statement, with no window in which a stale row could be read.
-- Nothing polls for that and no code path can forget it.
--
-- If the freed slot is taken again, the pair is a new pair and the notification may appear
-- again. That is correct: the situation is new.
CREATE TABLE notifications (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  -- The reader's own booking, the one that is about to end.
  booking_id      uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  -- The booking that takes the room straight after it.
  next_booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  kind            text NOT NULL,
  -- What the row says, snapshotted at the moment it was written: title, end instant, room
  -- and who takes it next. The panel then needs no join, and the row cannot outlive the two
  -- bookings it was built from anyway.
  payload         jsonb NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  read_at         timestamptz,
  CONSTRAINT notifications_once UNIQUE (booking_id, next_booking_id, kind)
);
--> statement-breakpoint
-- Both questions the bell asks are per reader, newest first: what the panel lists, and how
-- many of them are unread.
CREATE INDEX notifications_user_created_idx ON notifications (user_id, created_at DESC);
