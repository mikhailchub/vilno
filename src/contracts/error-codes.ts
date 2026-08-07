import { z } from 'zod';

// The closed list of API error codes (§8). The client maps `code` onto dictionary text;
// `message` exists for curl and logs and is never parsed.
export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'TITLE_INVALID',
  'NOT_ALIGNED',
  'DURATION_INVALID',
  'OUTSIDE_WORKING_HOURS',
  'IN_THE_PAST',
  'SLOT_TAKEN',
  'ROOM_NOT_FOUND',
  'BOOKING_NOT_FOUND',
  'NOTIFICATION_NOT_FOUND',
  'RANGE_TOO_LARGE',
  'EMAIL_TAKEN',
  'INVALID_CREDENTIALS',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'EMAIL_NOT_VERIFIED',
  'VERIFICATION_INVALID',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/** The HTTP status every code travels with; the pairing is part of the contract (§8). */
export const ERROR_STATUS: Record<ErrorCode, number> = {
  VALIDATION_FAILED: 400,
  TITLE_INVALID: 400,
  NOT_ALIGNED: 400,
  DURATION_INVALID: 400,
  OUTSIDE_WORKING_HOURS: 400,
  IN_THE_PAST: 400,
  RANGE_TOO_LARGE: 400,
  VERIFICATION_INVALID: 400,
  INVALID_CREDENTIALS: 401,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  EMAIL_NOT_VERIFIED: 403,
  ROOM_NOT_FOUND: 404,
  BOOKING_NOT_FOUND: 404,
  NOTIFICATION_NOT_FOUND: 404,
  SLOT_TAKEN: 409,
  EMAIL_TAKEN: 409,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_ERROR: 500,
};

/**
 * One date a request was refused on, for the refusals that are about several dates at once
 * rather than about a field. Only series creation sets these (§7): a weekly series is
 * accepted or refused whole, and "which Tuesdays" is the only useful thing to say about a
 * refusal that names eight of them.
 *
 * `title` is the booking already holding the slot, present when a slot is taken and absent
 * when the date itself is the problem — the two refusals then read as the same list with
 * one column more or less, which is what they are to the reader.
 */
export const errorConflictSchema = z.object({
  officeDate: z.string(),
  startAt: z.string(),
  title: z.string().optional(),
});

export type ErrorConflict = z.infer<typeof errorConflictSchema>;

// The single error envelope every endpoint returns. `fieldErrors` is a map because zod
// reports several fields at once.
export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    fieldErrors: z.record(z.string(), z.string()).optional(),
    conflicts: z.array(errorConflictSchema).optional(),
  }),
});

export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
