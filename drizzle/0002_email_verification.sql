-- Bonus 6: email confirmation in dev mode (§14, no. 6). One row per issued link.
--
-- The plan's DDL (§4) calls the key column token_hash. This table keeps the token itself,
-- and the difference is the whole point of the dev mode: the confirmation link is shown in
-- the interface rather than sent anywhere, the band redraws it on every authenticated page,
-- and a digest cannot be turned back into the URL it stands for. Issuing a fresh token on
-- each render instead would make a GET write to the database, which §8 rules out for exactly
-- the reason it rules it out for notification polling.
--
-- The consequence is that the token is a bearer credential at rest, so this is a development
-- feature and nothing else: EMAIL_VERIFICATION=off removes it entirely, and a real
-- deployment that mails the link would store the digest and drop this comment with it.
CREATE TABLE email_verification_tokens (
  token       text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- True for the links the reader asked for, false for the one registration issued and the
  -- one the band issues when nothing live is left. The one-per-minute limit counts only the
  -- first kind: it is a limit on the endpoint, and a reader who has just registered has not
  -- used it yet.
  requested   boolean NOT NULL DEFAULT false,
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- "The newest link for this reader" is asked twice: by the band, which renders it, and by
-- the resend limit, which measures how long ago the last one was asked for.
CREATE INDEX evt_user_idx ON email_verification_tokens (user_id, created_at DESC);
