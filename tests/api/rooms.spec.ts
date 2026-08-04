import { describe, expect, it } from 'vitest';

import type { PublicUser } from '@/contracts/auth';
import type { ErrorEnvelope } from '@/contracts/error-codes';
import { roomSchema, type Room } from '@/contracts/rooms';

import { client, uniqueEmail } from './support/client';

interface RoomsPayload {
  rooms: Room[];
}

interface UserPayload {
  user: PublicUser;
}

async function signedIn() {
  const api = client();
  const created = await api.post<UserPayload>('/api/auth/register', {
    body: {
      name: 'Telemachus',
      email: uniqueEmail('telemachus'),
      password: 'wine-dark-sea',
    },
  });
  expect(created.status).toBe(201);
  return api;
}

describe('GET /api/rooms', () => {
  it('requires a session because room and schedule reads are private', async () => {
    const result = await client().get<ErrorEnvelope>('/api/rooms');

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns the room contract to an authenticated user without caching it', async () => {
    const result = await (await signedIn()).get<RoomsPayload>('/api/rooms');

    expect(result.status).toBe(200);
    expect(result.body.rooms.every((room) => roomSchema.safeParse(room).success)).toBe(true);
    expect(result.header('cache-control')).toContain('no-store');
  });

  it('keeps only rooms at or above minCapacity', async () => {
    const result = await (await signedIn()).get<RoomsPayload>('/api/rooms?minCapacity=10');

    expect(result.status).toBe(200);
    expect(result.body.rooms.map((room) => room.slug)).toEqual(['scheria', 'hades', 'troy']);
    expect(result.body.rooms.every((room) => room.capacity >= 10)).toBe(true);
  });

  it.each(['0', '-2', '3.5', 'many'])('rejects minCapacity=%s as a bad query', async (value) => {
    const result = await (
      await signedIn()
    ).get<ErrorEnvelope>(`/api/rooms?minCapacity=${encodeURIComponent(value)}`);

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VALIDATION_FAILED');
    expect(result.body.error.fieldErrors?.minCapacity).toBe('must be a positive integer');
  });
});
