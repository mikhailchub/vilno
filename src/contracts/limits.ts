// Numeric boundaries shared by validation, the database CHECKs and the UI. One constant per
// fact, cited from every layer that needs it, so the copies cannot drift apart silently.

/** Booking title length after trim (§5, invariant 1). */
export const TITLE_MIN_LENGTH = 1;
export const TITLE_MAX_LENGTH = 100;

/** Booking duration bounds, inclusive (§5, invariant 3). */
export const DURATION_MIN_MINUTES = 30;
export const DURATION_MAX_MINUTES = 240;

// Schedule read range cap: the UI never asks for more than 7 days, and the API refuses more
// than 31, so a single request cannot scan the whole table (§8).
export const RANGE_MAX_DAYS = 31;

/** Password length in characters — not bytes, which is why argon2 and not bcrypt. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

/** User display name length after trim (users_name_len CHECK). */
export const NAME_MIN_LENGTH = 1;
export const NAME_MAX_LENGTH = 80;

// Weekly series bounds: one occurrence is an ordinary booking, and without a ceiling a
// single request could insert arbitrarily many rows; 12 covers a quarter of weekly meetings.
export const MIN_SERIES_OCCURRENCES = 2;
export const MAX_SERIES_OCCURRENCES = 12;

// Email confirmation (§14, no. 6). An hour is long enough that a reader who wandered off
// still has a working link, short enough that the sentence on the expired screen — "links
// last an hour" — is worth saying. The resend limit is per user, not per address, because
// asking again needs a session.
export const VERIFICATION_TTL_MINUTES = 60;
export const VERIFICATION_RESEND_COOLDOWN_SECONDS = 60;

// How many notifications the panel holds (§14, no. 7). The panel scrolls rather than
// paginates — there is no "older" control and no endpoint behind one — so the list is capped
// at what a reader would still scroll through, and anything past that has been overtaken by
// events anyway: every notification is about a booking that has since ended.
export const NOTIFICATIONS_PANEL_LIMIT = 20;

// /my-bookings page size: small enough to read at a glance, large enough that "load more"
// stays rare for a normal history.
export const MY_BOOKINGS_PAGE_SIZE_DEFAULT = 10;
export const MY_BOOKINGS_PAGE_SIZE_MAX = 50;
