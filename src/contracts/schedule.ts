import { z } from 'zod';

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

/** One booking as the weekly schedule reads it directly from the application service. */
export interface ScheduleBooking {
  readonly id: string;
  readonly roomId: string;
  readonly userId: string;
  readonly title: string;
  readonly startAt: Date;
  readonly endAt: Date;
  readonly authorName: string;
}

export interface RoomSchedule {
  readonly roomId: string;
  readonly from: Date;
  readonly to: Date;
  readonly bookings: readonly ScheduleBooking[];
}
