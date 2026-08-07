import { z } from 'zod';

// Bonus 7 (§14, no. 7). One kind of notification exists, and naming it in a constant is what
// keeps the unique constraint's third column meaningful: a second kind would be a second
// sentence and a second reason, not a flag on this one.
export const NOTIFICATION_KIND_ENDS_NEXT = 'ends_next_taken';

/**
 * What a notification says, snapshotted when the row is written. Instants travel as strings,
 * as everywhere else on the wire (§6.5): the browser only formats them, and both room names
 * ride along so the panel reads in the reader's language without a join.
 */
export const notificationPayloadSchema = z.object({
  /** The reader's own booking, the one that is ending. */
  title: z.string(),
  /** When it ends — the time the sentence and the meta line both name. */
  endAt: z.string(),
  roomId: z.uuid(),
  roomNameEn: z.string(),
  roomNameUk: z.string(),
  /** Who has the room straight after. */
  nextAuthorName: z.string(),
});

export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;

export const notificationItemSchema = z.object({
  id: z.uuid(),
  bookingId: z.uuid(),
  kind: z.string(),
  payload: notificationPayloadSchema,
});

export type NotificationItem = z.infer<typeof notificationItemSchema>;

/**
 * The answer to POST /api/me/notifications/poll (§8).
 *
 * `newItems` holds only the rows this call inserted. That is the whole contract: the unique
 * index guarantees one row per pair however many tabs are polling, and RETURNING guarantees
 * one showing — a poll that handed back the unread list instead would re-toast the same
 * notification every 25 seconds for as long as the tab stayed open.
 */
export const notificationPollSchema = z.object({
  newItems: z.array(notificationItemSchema),
  unreadCount: z.number().int().nonnegative(),
});

export type NotificationPollResult = z.infer<typeof notificationPollSchema>;

/** One row of the panel: a notification, plus whether the reader has opened it. */
export interface NotificationRow extends NotificationItem {
  readonly read: boolean;
}

/**
 * What the bell is rendered from on the first paint, read straight from the service by the
 * Server Component (§8). The client never fetches an initial state; it only polls.
 */
export interface NotificationPanelState {
  readonly rows: readonly NotificationRow[];
  readonly unreadCount: number;
}
