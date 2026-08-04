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
}
