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

// The single error envelope every endpoint returns. `fieldErrors` is a map because zod
// reports several fields at once.
export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    fieldErrors: z.record(z.string(), z.string()).optional(),
  }),
});

export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
