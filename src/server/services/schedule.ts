import 'server-only';

import { and, asc, eq, gt, lt } from 'drizzle-orm';

import { RANGE_MAX_DAYS } from '@/contracts/limits';
import type { RoomSchedule, ScheduleRangeQuery } from '@/contracts/schedule';
import { durationMinutes } from '@/domain/time';

import { db } from '../db/client';
import { bookings, rooms, users } from '../db/schema';
import { ApiError } from '../http/errors';
import type { AuthUser } from './auth';
import { seriesFollowingCount } from './bookings';

const MAX_RANGE_MINUTES = RANGE_MAX_DAYS * 24 * 60;

/**
 * Reads the bookings that overlap one room range. The actor stays explicit even though all
 * authenticated users see the same schedule: services never recover identity from transport.
 */
export async function listRoomSchedule(
  _actor: AuthUser,
  roomId: string,
  range: ScheduleRangeQuery,
): Promise<RoomSchedule> {
  if (durationMinutes(range.from, range.to) > MAX_RANGE_MINUTES) {
    throw new ApiError(
      'RANGE_TOO_LARGE',
      `Schedule ranges may cover at most ${RANGE_MAX_DAYS} days.`,
    );
  }

  const [room] = await db()
    .select({ id: rooms.id })
    .from(rooms)
    .where(eq(rooms.id, roomId))
    .limit(1);
  if (room === undefined) {
    throw new ApiError('ROOM_NOT_FOUND', 'The requested room does not exist.');
  }

  const rows = await db()
    .select({
      id: bookings.id,
      roomId: bookings.roomId,
      userId: bookings.userId,
      title: bookings.title,
      startAt: bookings.startAt,
      endAt: bookings.endAt,
      authorName: users.name,
      seriesId: bookings.seriesId,
      // Read for every chip rather than only for the reader's own: a signed-in reader
      // already sees each booking's title, author and hours, so how many weeks a visible
      // series still runs for is not a fact this query is keeping from them.
      seriesFollowing: seriesFollowingCount,
    })
    .from(bookings)
    .innerJoin(users, eq(bookings.userId, users.id))
    .where(
      and(
        eq(bookings.roomId, roomId),
        lt(bookings.startAt, range.to),
        gt(bookings.endAt, range.from),
      ),
    )
    .orderBy(asc(bookings.startAt), asc(bookings.id));

  return { roomId, from: range.from, to: range.to, bookings: rows };
}
