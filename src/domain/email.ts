// The stored form of an address, and the only one the unique index ever sees. The
// users_email_norm CHECK repeats the same rule in SQL, so a row that skipped this function
// cannot reach the table.
//
// Normalisation stops at trim and case: dots and plus tags are left alone. Stripping them
// is a Gmail convention, not an email rule — applied everywhere it would silently merge two
// genuinely different mailboxes into one account.
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}
