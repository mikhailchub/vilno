import { z } from 'zod';

export const minimumCapacitySchema = z.coerce
  .number({ error: 'must be a positive integer' })
  .int({ error: 'must be a positive integer' })
  .positive({ error: 'must be a positive integer' });

export const roomsQuerySchema = z.object({
  minCapacity: minimumCapacitySchema.optional(),
});

export const roomSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  nameEn: z.string(),
  nameUk: z.string(),
  floor: z.number().int(),
  capacity: z.number().int().positive(),
});

export type RoomsQuery = z.infer<typeof roomsQuerySchema>;
export type Room = z.infer<typeof roomSchema>;
