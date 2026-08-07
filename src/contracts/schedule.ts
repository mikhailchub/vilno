import { z } from 'zod';

import type { BookingView } from './booking';
import { isoInstantSchema } from './instant';

// Ordering is part of the shape; the 31-day cap is not — exceeding it answers with its own
// RANGE_TOO_LARGE code (see limits.ts), which a schema-level issue could not express.
export const scheduleRangeQuerySchema = z
  .object({
    from: isoInstantSchema,
    to: isoInstantSchema,
  })
  .refine((range) => range.from.getTime() < range.to.getTime(), {
    message: 'must be after from',
    path: ['to'],
  });

export type ScheduleRangeQuery = z.infer<typeof scheduleRangeQuerySchema>;

/**
 * One booking as the weekly schedule reads it directly from the application service. The
 * shape is the one creation returns, and deliberately one declaration: a grid row and a
 * freshly created booking that could drift apart would drift apart.
 *
 * The one addition is a read-time count, not a stored fact: how many occurrences of the same
 * series are still ahead of this one. The cancel dialog needs it before the reader chooses a
 * scope — the label has to say "Cancel 6 bookings" while there are six — and it is zero for
 * everything that is not part of a series.
 */
export type ScheduleBooking = BookingView & { readonly seriesFollowing: number };

export interface RoomSchedule {
  readonly roomId: string;
  readonly from: Date;
  readonly to: Date;
  readonly bookings: readonly ScheduleBooking[];
}
