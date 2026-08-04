import 'server-only';

import { asc } from 'drizzle-orm';

import type { Room } from '@/contracts/rooms';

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
export async function listRooms(_actor: AuthUser): Promise<Room[]> {
  return db().select(publicColumns).from(rooms).orderBy(asc(rooms.floor), asc(rooms.nameEn));
}
