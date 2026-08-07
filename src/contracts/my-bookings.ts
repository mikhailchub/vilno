import { z } from 'zod';

import { parseIsoInstant } from '@/domain/time';

import { MY_BOOKINGS_PAGE_SIZE_DEFAULT, MY_BOOKINGS_PAGE_SIZE_MAX } from './limits';

export const MY_BOOKINGS_SCOPES = ['upcoming', 'past'] as const;
export type MyBookingsScope = (typeof MY_BOOKINGS_SCOPES)[number];

/** The keyset a page resumes from: `(start_at, id)`, per §5's cursor pagination. */
export interface MyBookingsCursor {
  readonly startAt: Date;
  readonly id: string;
}

// Not base64: an ISO instant and a uuid never contain the separator, so the plain join round
// trips exactly and needs no extra dependency. The cursor still travels as one opaque query
// value — nothing about its shape is part of the contract the client reads.
export function encodeCursor(cursor: MyBookingsCursor): string {
  return `${cursor.startAt.toISOString()}_${cursor.id}`;
}

export function decodeCursor(value: string): MyBookingsCursor | null {
  const separator = value.indexOf('_');
  if (separator < 0) return null;
  const startAt = parseIsoInstant(value.slice(0, separator));
  const id = value.slice(separator + 1);
  if (startAt === null || !z.uuid().safeParse(id).success) return null;
  return { startAt, id };
}

const cursorSchema = z.string().transform((value, ctx) => {
  const decoded = decodeCursor(value);
  if (decoded === null) {
    ctx.addIssue({ code: 'custom', message: 'is not a valid cursor' });
    return z.NEVER;
  }
  return decoded;
});

export const myBookingsQuerySchema = z.object({
  scope: z.enum(MY_BOOKINGS_SCOPES),
  cursor: cursorSchema.optional(),
  limit: z.coerce
    .number({ error: 'must be a positive integer' })
    .int({ error: 'must be a positive integer' })
    .min(1)
    .max(MY_BOOKINGS_PAGE_SIZE_MAX)
    .default(MY_BOOKINGS_PAGE_SIZE_DEFAULT),
});

export type MyBookingsQuery = z.infer<typeof myBookingsQuerySchema>;

/**
 * The wire shape of one page, read by the client's "load more" fetch. Instants stay strings
 * here — the browser only ever needs to format them, and §6.5 reserves parsing them into
 * Dates for the domain layer at the point of use, same as the rest of the client (§6.1).
 */
/**
 * Where a booking sits in its weekly series, for the rows that belong to one (§14, no. 8).
 *
 * `position` and `total` come from what the series asked for, so a cancelled Tuesday never
 * renumbers the ones after it; `following` counts the occurrences that actually remain and
 * are still ahead, because that is the number the cancel dialog is about to act on. The two
 * answer different questions and are allowed to disagree.
 */
export const myBookingSeriesSchema = z.object({
  id: z.uuid(),
  /** Null when the occurrence no longer sits on its own series' seven-day grid. */
  position: z.number().int().positive().nullable(),
  total: z.number().int().positive(),
  following: z.number().int().nonnegative(),
});

export type MyBookingSeries = z.infer<typeof myBookingSeriesSchema>;

export const myBookingsPageSchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      roomId: z.uuid(),
      roomNameEn: z.string(),
      roomNameUk: z.string(),
      title: z.string(),
      startAt: z.string(),
      endAt: z.string(),
      series: myBookingSeriesSchema.nullable(),
    }),
  ),
  nextCursor: z.string().nullable(),
});

export type MyBookingsWirePage = z.infer<typeof myBookingsPageSchema>;
export type MyBookingSummaryWire = MyBookingsWirePage['items'][number];

/** One booking as the service reads it: the same shape, with instants as Dates. */
export interface MyBookingSummary {
  readonly id: string;
  readonly roomId: string;
  readonly roomNameEn: string;
  readonly roomNameUk: string;
  readonly title: string;
  readonly startAt: Date;
  readonly endAt: Date;
  readonly series: MyBookingSeries | null;
}

export interface MyBookingsPage {
  readonly items: readonly MyBookingSummary[];
  readonly nextCursor: string | null;
}
