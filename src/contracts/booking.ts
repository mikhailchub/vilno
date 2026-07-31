import { z } from 'zod';

import { isoInstantSchema } from './instant';
import { TITLE_MAX_LENGTH, TITLE_MIN_LENGTH } from './limits';

// Shape validation only: the §5 booking invariants (alignment, working hours, duration,
// future start) are domain rules with their own error codes, checked after this parse.
export const createBookingBodySchema = z.object({
  roomId: z.uuid(),
  title: z.string().trim().min(TITLE_MIN_LENGTH).max(TITLE_MAX_LENGTH),
  startAt: isoInstantSchema,
  endAt: isoInstantSchema,
});

/** Parsed form: instants are Dates. */
export type CreateBookingBody = z.infer<typeof createBookingBodySchema>;
/** Wire form: instants are ISO strings. */
export type CreateBookingInput = z.input<typeof createBookingBodySchema>;
