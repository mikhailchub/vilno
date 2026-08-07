import { z } from 'zod';

import { isoInstantSchema } from './instant';

// Shape validation only: every §5 booking invariant — the title length included — is a
// domain rule carrying its own error code (§8), checked after this parse. The trim happens
// here so the length that is checked and the title that is stored are the same string.
export const createBookingBodySchema = z.object({
  roomId: z.uuid(),
  title: z.string().trim(),
  startAt: isoInstantSchema,
  endAt: isoInstantSchema,
});

// How much of a series a cancellation takes with it (§14, no. 8). "occurrence" is the
// default in the schema as well as in the dialog: the narrower, reversible act is what an
// unqualified DELETE means, so an old client — or a curl without the parameter — cancels one
// booking rather than a quarter of them.
export const CANCEL_SCOPES = ['occurrence', 'series'] as const;
export type CancelScope = (typeof CANCEL_SCOPES)[number];
export const cancelScopeSchema = z.enum(CANCEL_SCOPES).default('occurrence');

/** Parsed form: instants are Dates. */
export type CreateBookingBody = z.infer<typeof createBookingBodySchema>;
/** Wire form: instants are ISO strings. */
export type CreateBookingInput = z.input<typeof createBookingBodySchema>;

/** One booking as every read and every write hands it back. Instants serialise to ISO. */
export interface BookingView {
  readonly id: string;
  readonly roomId: string;
  readonly userId: string;
  readonly title: string;
  readonly startAt: Date;
  readonly endAt: Date;
  readonly authorName: string;
  /** The weekly series this occurrence belongs to, or null for an ordinary booking. */
  readonly seriesId: string | null;
}
