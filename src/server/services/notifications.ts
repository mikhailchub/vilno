import 'server-only';

import { aliasedTable, and, desc, eq, gt, isNull, lte, sql } from 'drizzle-orm';

import { NOTIFICATIONS_PANEL_LIMIT } from '@/contracts/limits';
import {
  NOTIFICATION_KIND_ENDS_NEXT,
  type NotificationItem,
  type NotificationPanelState,
  type NotificationPollResult,
} from '@/contracts/notifications';
import { addMinutes, nowUtc } from '@/domain/time';

import { db } from '../db/client';
import { bookings, notifications, rooms, users } from '../db/schema';
import { env } from '../env';
import { ApiError } from '../http/errors';
import type { AuthUser } from './auth';

/**
 * Bonus 7 (§14, no. 7), with no scheduler and no worker behind it.
 *
 * Polling is the whole mechanism: every 25 seconds an open tab asks this service whether the
 * condition holds *now* — one of my bookings ends within NOTIFY_BEFORE_MINUTES, and the room
 * is taken straight after — and the answer is computed from the current state of the
 * database rather than from a queue somebody has to keep. Nothing accumulates between polls,
 * so nothing can be stale, and a reader who never opens the application is never a backlog.
 */

/** How many unread notifications the reader has, after whatever this call just did. */
async function unreadCountFor(userId: string): Promise<number> {
  const [counted] = await db()
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return counted?.count ?? 0;
}

/**
 * Runs one poll: find the pairs, insert what is new, and hand back only what was inserted.
 *
 * The write is what makes this POST rather than GET (§8) — a method a browser may take on
 * its own initiative, on a prefetch or out of a cache, must not create rows.
 */
export async function pollNotifications(actor: AuthUser): Promise<NotificationPollResult> {
  const now = nowUtc();
  const horizon = addMinutes(now, env().NOTIFY_BEFORE_MINUTES);
  const nextBooking = aliasedTable(bookings, 'next_booking');

  // "The next slot is taken" is an equality, not a search: bookings are half-open, so the
  // booking that takes the room straight after is the one starting exactly where mine ends.
  // Both sides of the join are served by bookings_room_start_idx and bookings_user_end_idx.
  const candidates = await db()
    .select({
      bookingId: bookings.id,
      nextBookingId: nextBooking.id,
      title: bookings.title,
      endAt: bookings.endAt,
      roomId: rooms.id,
      roomNameEn: rooms.nameEn,
      roomNameUk: rooms.nameUk,
      nextAuthorName: users.name,
    })
    .from(bookings)
    .innerJoin(
      nextBooking,
      and(eq(nextBooking.roomId, bookings.roomId), eq(nextBooking.startAt, bookings.endAt)),
    )
    .innerJoin(rooms, eq(rooms.id, bookings.roomId))
    .innerJoin(users, eq(users.id, nextBooking.userId))
    .where(
      and(eq(bookings.userId, actor.id), gt(bookings.endAt, now), lte(bookings.endAt, horizon)),
    );

  const newItems: NotificationItem[] =
    candidates.length === 0
      ? []
      : await db()
          .insert(notifications)
          .values(
            candidates.map((candidate) => ({
              userId: actor.id,
              bookingId: candidate.bookingId,
              nextBookingId: candidate.nextBookingId,
              kind: NOTIFICATION_KIND_ENDS_NEXT,
              payload: {
                title: candidate.title,
                endAt: candidate.endAt.toISOString(),
                roomId: candidate.roomId,
                roomNameEn: candidate.roomNameEn,
                roomNameUk: candidate.roomNameUk,
                nextAuthorName: candidate.nextAuthorName,
              },
            })),
          )
          // The unique constraint decides which of two simultaneous polls writes the row;
          // RETURNING then decides which of them shows it. The loser gets an empty list and
          // says nothing, which is exactly right — the notification is already on screen.
          .onConflictDoNothing({
            target: [notifications.bookingId, notifications.nextBookingId, notifications.kind],
          })
          .returning({
            id: notifications.id,
            bookingId: notifications.bookingId,
            kind: notifications.kind,
            payload: notifications.payload,
          });

  return { newItems, unreadCount: await unreadCountFor(actor.id) };
}

/**
 * The list and the count the bell is first rendered from, read by the Server Component
 * without a round trip (§8). Reading never writes: a page render must not be able to
 * manufacture a notification.
 */
export async function notificationPanelState(actor: AuthUser): Promise<NotificationPanelState> {
  const rows = await db()
    .select({
      id: notifications.id,
      bookingId: notifications.bookingId,
      kind: notifications.kind,
      payload: notifications.payload,
      readAt: notifications.readAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, actor.id))
    .orderBy(desc(notifications.createdAt))
    .limit(NOTIFICATIONS_PANEL_LIMIT);

  return {
    rows: rows.map(({ readAt, ...row }) => ({ ...row, read: readAt !== null })),
    unreadCount: await unreadCountFor(actor.id),
  };
}

/**
 * Marks one notification read. Ownership lives in the UPDATE itself, as it does for
 * cancellation (§8.1): a row belonging to somebody else matches nothing and is answered as
 * absent, which is also all a stranger is entitled to learn about it.
 *
 * `COALESCE` rather than a `read_at IS NULL` guard: opening the same row from two tabs is
 * not an error, and the first opening is the one worth keeping.
 */
export async function markNotificationRead(actor: AuthUser, id: string): Promise<void> {
  const [updated] = await db()
    .update(notifications)
    .set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
    .where(and(eq(notifications.id, id), eq(notifications.userId, actor.id)))
    .returning({ id: notifications.id });

  if (updated === undefined) {
    throw new ApiError('NOTIFICATION_NOT_FOUND', 'That notification is no longer there.');
  }
}
