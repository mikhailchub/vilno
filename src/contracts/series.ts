import { z } from 'zod';

import type { BookingView } from './booking';
import { isoInstantSchema } from './instant';
import { MAX_SERIES_OCCURRENCES, MIN_SERIES_OCCURRENCES } from './limits';

// Bonus 8 (§14, no. 8). A series request is a single booking plus a count: the first
// occurrence carries the room, the title and both ends, and the rest are worked out from it
// on the office calendar. Nothing about the later occurrences travels over the wire, so a
// client cannot ask for a series whose dates disagree with its own anchor.
export const createSeriesBodySchema = z.object({
  roomId: z.uuid(),
  title: z.string().trim(),
  startAt: isoInstantSchema,
  endAt: isoInstantSchema,
  occurrences: z
    .number({ error: 'must be a whole number of occurrences' })
    .int({ error: 'must be a whole number of occurrences' })
    .min(MIN_SERIES_OCCURRENCES)
    .max(MAX_SERIES_OCCURRENCES),
});

/** Parsed form: instants are Dates. */
export type CreateSeriesBody = z.infer<typeof createSeriesBodySchema>;
/** Wire form: instants are ISO strings. */
export type CreateSeriesInput = z.input<typeof createSeriesBodySchema>;

/**
 * Every count the interface may offer, so the select and the schema cannot disagree about
 * what is bookable. Nothing in the UI can submit 1 or 13 because nothing in the UI can name
 * them.
 */
export const SERIES_OCCURRENCE_CHOICES: readonly number[] = Array.from(
  { length: MAX_SERIES_OCCURRENCES - MIN_SERIES_OCCURRENCES + 1 },
  (_unused, index) => MIN_SERIES_OCCURRENCES + index,
);

/** What a created series hands back: the series key and every occurrence it wrote. */
export interface SeriesView {
  readonly seriesId: string;
  readonly bookings: readonly BookingView[];
}
