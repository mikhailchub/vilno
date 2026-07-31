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

export const roomsQuerySchema = z.object({
  minCapacity: z.coerce.number().int().positive().optional(),
});

export type RoomsQuery = z.infer<typeof roomsQuerySchema>;
