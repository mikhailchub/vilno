import { describe, expect, it } from 'vitest';

import type { PublicUser } from '@/contracts/auth';
import type { ErrorEnvelope } from '@/contracts/error-codes';
import { roomSchema, type Room } from '@/contracts/rooms';
import { nowUtc, officeWeek, weekRange } from '@/domain/time';

import { client, uniqueEmail } from './support/client';

interface RoomsPayload {
  rooms: Room[];
}

interface UserPayload {
  user: PublicUser;
}

interface SchedulePayload {
  roomId: string;
  from: string;
  to: string;
  bookings: Array<{
    id: string;
    roomId: string;
    userId: string;
    title: string;
    startAt: string;
    endAt: string;
    authorName: string;
  }>;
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

describe('GET /api/rooms/:roomId/bookings', () => {
  const range = 'from=2026-07-01T00%3A00%3A00Z&to=2026-07-08T00%3A00%3A00Z';

  it('requires a session before reading a schedule', async () => {
    const result = await client().get<ErrorEnvelope>(
      `/api/rooms/3f1d3c1e-9d3b-4f9a-8f5e-2b7a4c6d8e9f/bookings?${range}`,
    );

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns one room range in start order without caching it', async () => {
    const api = await signedIn();
    const roomsResult = await api.get<RoomsPayload>('/api/rooms');
    const room = roomsResult.body.rooms.find((candidate) => candidate.slug === 'ithaca');
    expect(room).toBeDefined();

    const currentWeek = weekRange(officeWeek(nowUtc()));
    const currentRange = new URLSearchParams({
      from: currentWeek.from.toISOString(),
      to: currentWeek.to.toISOString(),
    });
    const result = await api.get<SchedulePayload>(
      `/api/rooms/${room!.id}/bookings?${currentRange}`,
    );

    expect(result.status).toBe(200);
    expect(result.body.roomId).toBe(room!.id);
    expect(result.body.from).toBe(currentWeek.from.toISOString());
    expect(result.body.to).toBe(currentWeek.to.toISOString());
    expect(result.body.bookings.length).toBeGreaterThan(0);
    expect(result.body.bookings.every((booking) => booking.roomId === room!.id)).toBe(true);
    expect(result.body.bookings.every((booking) => booking.authorName.length > 0)).toBe(true);
    expect(result.body.bookings.map((booking) => booking.startAt)).toEqual(
      [...result.body.bookings].map((booking) => booking.startAt).sort(),
    );
    expect(result.header('cache-control')).toContain('no-store');
  });

  it('rejects a range over 31 days with RANGE_TOO_LARGE', async () => {
    const api = await signedIn();
    const roomsResult = await api.get<RoomsPayload>('/api/rooms');
    const room = roomsResult.body.rooms[0];
    expect(room).toBeDefined();

    const result = await api.get<ErrorEnvelope>(
      `/api/rooms/${room!.id}/bookings?from=2026-07-01T00%3A00%3A00Z&to=2026-08-10T00%3A00%3A00Z`,
    );

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('RANGE_TOO_LARGE');
  });

  it('returns ROOM_NOT_FOUND for an absent room', async () => {
    const result = await (
      await signedIn()
    ).get<ErrorEnvelope>(`/api/rooms/11111111-1111-4111-8111-111111111111/bookings?${range}`);

    expect(result.status).toBe(404);
    expect(result.body.error.code).toBe('ROOM_NOT_FOUND');
  });

  it('rejects missing, invalid and reversed range inputs', async () => {
    const api = await signedIn();
    const roomsResult = await api.get<RoomsPayload>('/api/rooms');
    const room = roomsResult.body.rooms[0];
    expect(room).toBeDefined();

    for (const query of [
      'from=2026-07-01T00%3A00%3A00Z',
      'from=yesterday&to=tomorrow',
      'from=2026-07-08T00%3A00%3A00Z&to=2026-07-01T00%3A00%3A00Z',
    ]) {
      const result = await api.get<ErrorEnvelope>(`/api/rooms/${room!.id}/bookings?${query}`);
      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('VALIDATION_FAILED');
    }
  });
});
