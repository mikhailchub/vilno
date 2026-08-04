import 'server-only';

import { asc, gte } from 'drizzle-orm';

import type { Room, RoomsQuery } from '@/contracts/rooms';

import { db } from '../db/client';
import { rooms } from '../db/schema';
import type { AuthUser } from './auth';

const publicColumns = {
  id: rooms.id,
  slug: rooms.slug,
  nameEn: rooms.nameEn,
  nameUk: rooms.nameUk,
  floor: rooms.floor,
  capacity: rooms.capacity,
};

/**
 * Lists rooms visible to an authenticated actor. The actor is deliberately explicit even
 * though every signed-in user currently sees the same rooms: services never read sessions.
 */
export async function listRooms(_actor: AuthUser, query: RoomsQuery = {}): Promise<Room[]> {
  return db()
    .select(publicColumns)
    .from(rooms)
    .where(query.minCapacity === undefined ? undefined : gte(rooms.capacity, query.minCapacity))
    .orderBy(asc(rooms.floor), asc(rooms.nameEn));
}
