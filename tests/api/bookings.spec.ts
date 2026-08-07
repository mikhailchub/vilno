import { describe, expect, it } from 'vitest';

import type { BookingView } from '@/contracts/booking';
import type { ErrorEnvelope } from '@/contracts/error-codes';
import { TITLE_MAX_LENGTH } from '@/contracts/limits';
import type { Room } from '@/contracts/rooms';
import {
  addOfficeDays,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  type OfficeDate,
} from '@/domain/time';

import { BASE_URL, client, confirmEmail, uniqueEmail, type Client } from './support/client';

interface BookingPayload {
  booking: Omit<BookingView, 'startAt' | 'endAt'> & { startAt: string; endAt: string };
}

interface RoomsPayload {
  rooms: Room[];
}

interface SchedulePayload {
  bookings: Array<{ title: string; startAt: string; endAt: string; authorName: string }>;
}

// The suite speaks to a live database that keeps whatever earlier runs wrote, so no test may
// aim at a fixed calendar cell. Each run picks one far-future day at random and walks
// forward from it; within a run every test therefore gets a day nobody else touches, and two
// runs would have to collide on the same random start to interfere at all.
const FIRST_DAY_AHEAD = 40;
const DAY_SPREAD = 4000;
const runBase = FIRST_DAY_AHEAD + Math.floor(Math.random() * DAY_SPREAD);
let dayCursor = 0;

function freshOfficeDate(): OfficeDate {
  dayCursor += 1;
  return addOfficeDays(officeDateOf(nowUtc()), runBase + dayCursor);
}

/** An office wall time on that day, as the ISO instant the API expects. */
function at(date: OfficeDate, hour: number, minute = 0): string {
  return officeMinuteOf(date, hour * 60 + minute).toISOString();
}

/** Registered and confirmed: everything below books, and invariant 11 refuses an account
 *  that has not followed its link. */
async function signedIn(): Promise<Client> {
  const api = client();
  const created = await api.post<{ verifyUrl?: string }>('/api/auth/register', {
    body: { name: 'Eurycleia', email: uniqueEmail('eurycleia'), password: 'olive-tree-bed' },
  });
  expect(created.status).toBe(201);
  expect(await confirmEmail(api, created.body.verifyUrl)).toBe(200);
  return api;
}

async function roomId(api: Client, slug = 'ithaca'): Promise<string> {
  const rooms = await api.get<RoomsPayload>('/api/rooms');
  const room = rooms.body.rooms.find((candidate) => candidate.slug === slug);
  expect(room, `seeded room ${slug}`).toBeDefined();
  return room!.id;
}

describe('POST /api/bookings', () => {
  it('creates a booking and hands it back with its author', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const date = freshOfficeDate();

    const result = await api.post<BookingPayload>('/api/bookings', {
      body: {
        roomId: room,
        title: 'Council of the winds',
        startAt: at(date, 10),
        endAt: at(date, 11),
      },
    });

    expect(result.status).toBe(201);
    expect(result.body.booking.roomId).toBe(room);
    expect(result.body.booking.title).toBe('Council of the winds');
    expect(result.body.booking.startAt).toBe(at(date, 10));
    expect(result.body.booking.endAt).toBe(at(date, 11));
    expect(result.body.booking.authorName).toBe('Eurycleia');
    expect(result.header('cache-control')).toContain('no-store');
  });

  it('shows the new booking in the schedule the grid reads', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const date = freshOfficeDate();

    const created = await api.post<BookingPayload>('/api/bookings', {
      body: { roomId: room, title: 'Loom inspection', startAt: at(date, 13), endAt: at(date, 14) },
    });
    expect(created.status).toBe(201);

    const range = new URLSearchParams({ from: at(date, 9), to: at(date, 19) });
    const schedule = await api.get<SchedulePayload>(`/api/rooms/${room}/bookings?${range}`);

    expect(schedule.status).toBe(200);
    expect(schedule.body.bookings).toContainEqual(
      expect.objectContaining({
        title: 'Loom inspection',
        startAt: at(date, 13),
        authorName: 'Eurycleia',
      }),
    );
  });

  it('trims the title before storing it', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const date = freshOfficeDate();

    const result = await api.post<BookingPayload>('/api/bookings', {
      body: { roomId: room, title: '  Padded  ', startAt: at(date, 10), endAt: at(date, 10, 30) },
    });

    expect(result.status).toBe(201);
    expect(result.body.booking.title).toBe('Padded');
  });

  it('accepts a booking that starts exactly when another ends', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const date = freshOfficeDate();

    const first = await api.post<BookingPayload>('/api/bookings', {
      body: { roomId: room, title: 'Council', startAt: at(date, 10), endAt: at(date, 11) },
    });
    const touching = await api.post<BookingPayload>('/api/bookings', {
      body: { roomId: room, title: 'The loom after', startAt: at(date, 11), endAt: at(date, 12) },
    });

    expect(first.status).toBe(201);
    expect(touching.status).toBe(201);
  });

  it('refuses a booking that overlaps an existing one with SLOT_TAKEN', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const date = freshOfficeDate();

    const first = await api.post<BookingPayload>('/api/bookings', {
      body: { roomId: room, title: 'Council', startAt: at(date, 10), endAt: at(date, 11) },
    });
    expect(first.status).toBe(201);

    const clash = await api.post<ErrorEnvelope>('/api/bookings', {
      body: {
        roomId: room,
        title: 'Late arrival',
        startAt: at(date, 10, 30),
        endAt: at(date, 11, 30),
      },
    });

    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe('SLOT_TAKEN');
  });

  it('keeps the same slot bookable in a different room', async () => {
    const api = await signedIn();
    const date = freshOfficeDate();
    const body = { title: 'Parallel councils', startAt: at(date, 10), endAt: at(date, 11) };

    const ithaca = await api.post<BookingPayload>('/api/bookings', {
      body: { ...body, roomId: await roomId(api, 'ithaca') },
    });
    const scheria = await api.post<BookingPayload>('/api/bookings', {
      body: { ...body, roomId: await roomId(api, 'scheria') },
    });

    expect(ithaca.status).toBe(201);
    expect(scheria.status).toBe(201);
  });

  describe('rejects each broken invariant with its own code', () => {
    it('answers NOT_ALIGNED for a quarter-hour start', async () => {
      const api = await signedIn();
      const date = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: {
          roomId: await roomId(api),
          title: 'Quarter past',
          startAt: at(date, 10, 15),
          endAt: at(date, 11, 15),
        },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('NOT_ALIGNED');
      expect(result.body.error.fieldErrors?.startAt).toBeDefined();
    });

    it('answers DURATION_INVALID for four and a half hours', async () => {
      const api = await signedIn();
      const date = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: {
          roomId: await roomId(api),
          title: 'The long council',
          startAt: at(date, 9),
          endAt: at(date, 13, 30),
        },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('DURATION_INVALID');
      expect(result.body.error.fieldErrors?.endAt).toBeDefined();
    });

    it('answers OUTSIDE_WORKING_HOURS for a start before the office opens', async () => {
      const api = await signedIn();
      const date = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: {
          roomId: await roomId(api),
          title: 'Before the doors open',
          startAt: at(date, 8, 30),
          endAt: at(date, 9, 30),
        },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('OUTSIDE_WORKING_HOURS');
      expect(result.body.error.fieldErrors?.startAt).toBeDefined();
    });

    it('answers OUTSIDE_WORKING_HOURS for an end after the office closes', async () => {
      const api = await signedIn();
      const date = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: {
          roomId: await roomId(api),
          title: 'After the doors close',
          startAt: at(date, 18, 30),
          endAt: at(date, 19, 30),
        },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('OUTSIDE_WORKING_HOURS');
      expect(result.body.error.fieldErrors?.endAt).toBeDefined();
    });

    it('answers IN_THE_PAST for a slot that has already gone', async () => {
      const api = await signedIn();
      const yesterday = addOfficeDays(officeDateOf(nowUtc()), -1);

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: {
          roomId: await roomId(api),
          title: 'Yesterday',
          startAt: at(yesterday, 10),
          endAt: at(yesterday, 11),
        },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('IN_THE_PAST');
      expect(result.body.error.fieldErrors?.startAt).toBeDefined();
    });

    it.each([
      ['an empty title', '   '],
      ['a title one character too long', 'a'.repeat(TITLE_MAX_LENGTH + 1)],
    ])('answers TITLE_INVALID for %s', async (_case, title) => {
      const api = await signedIn();
      const date = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: { roomId: await roomId(api), title, startAt: at(date, 10), endAt: at(date, 11) },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('TITLE_INVALID');
      expect(result.body.error.fieldErrors?.title).toBeDefined();
    });

    it('answers ROOM_NOT_FOUND for a room that does not exist', async () => {
      const api = await signedIn();
      const date = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: {
          roomId: '11111111-1111-4111-8111-111111111111',
          title: 'Nowhere',
          startAt: at(date, 10),
          endAt: at(date, 11),
        },
      });

      expect(result.status).toBe(404);
      expect(result.body.error.code).toBe('ROOM_NOT_FOUND');
    });

    it('answers VALIDATION_FAILED for a body that is the wrong shape', async () => {
      const api = await signedIn();
      const date = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings', {
        body: { roomId: 'not-a-uuid', title: 'Shapeless', startAt: at(date, 10), endAt: 'soon' },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('VALIDATION_FAILED');
      expect(Object.keys(result.body.error.fieldErrors ?? {})).toContain('roomId');
    });
  });

  it('answers UNAUTHENTICATED without a session', async () => {
    const date = freshOfficeDate();

    const result = await client().post<ErrorEnvelope>('/api/bookings', {
      body: {
        roomId: '11111111-1111-4111-8111-111111111111',
        title: 'Anonymous',
        startAt: at(date, 10),
        endAt: at(date, 11),
      },
    });

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a creation carrying a foreign Origin', async () => {
    const api = await signedIn();
    const date = freshOfficeDate();

    const result = await api.post<ErrorEnvelope>('/api/bookings', {
      headers: { origin: 'https://evil.example' },
      body: {
        roomId: await roomId(api),
        title: 'Cross site',
        startAt: at(date, 10),
        endAt: at(date, 11),
      },
    });

    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe('FORBIDDEN');
  });

  it('accepts a creation carrying our own Origin', async () => {
    const api = await signedIn();
    const date = freshOfficeDate();

    const result = await api.post<BookingPayload>('/api/bookings', {
      headers: { origin: new URL(BASE_URL).origin },
      body: {
        roomId: await roomId(api),
        title: 'Same site',
        startAt: at(date, 10),
        endAt: at(date, 11),
      },
    });

    expect(result.status).toBe(201);
  });
});

describe('DELETE /api/bookings/:id', () => {
  async function booked(title: string): Promise<{ api: Client; id: string; date: OfficeDate }> {
    const api = await signedIn();
    const room = await roomId(api);
    const date = freshOfficeDate();

    const created = await api.post<BookingPayload>('/api/bookings', {
      body: { roomId: room, title, startAt: at(date, 10), endAt: at(date, 11) },
    });
    expect(created.status).toBe(201);
    return { api, id: created.body.booking.id, date };
  }

  it('lets the owner cancel their own booking, and it leaves the schedule', async () => {
    const { api, id, date } = await booked('Council to be cancelled');

    const result = await api.delete(`/api/bookings/${id}`);
    expect(result.status).toBe(204);
    expect(result.header('cache-control')).toContain('no-store');

    const room = await roomId(api);
    const range = new URLSearchParams({ from: at(date, 9), to: at(date, 19) });
    const schedule = await api.get<SchedulePayload>(`/api/rooms/${room}/bookings?${range}`);
    expect(schedule.body.bookings.map((booking) => booking.title)).not.toContain(
      'Council to be cancelled',
    );
  });

  it('refuses to cancel a booking owned by someone else, and it stays booked', async () => {
    const { id, date } = await booked('Not yours to cancel');
    const stranger = await signedIn();

    const result = await stranger.delete<ErrorEnvelope>(`/api/bookings/${id}`);
    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe('FORBIDDEN');

    const room = await roomId(stranger);
    const range = new URLSearchParams({ from: at(date, 9), to: at(date, 19) });
    const schedule = await stranger.get<SchedulePayload>(`/api/rooms/${room}/bookings?${range}`);
    expect(schedule.body.bookings.map((booking) => booking.title)).toContain('Not yours to cancel');
  });

  it('answers BOOKING_NOT_FOUND for a booking that does not exist', async () => {
    const api = await signedIn();

    const result = await api.delete<ErrorEnvelope>(
      '/api/bookings/11111111-1111-4111-8111-111111111111',
    );

    expect(result.status).toBe(404);
    expect(result.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('answers BOOKING_NOT_FOUND for a malformed id without touching the database', async () => {
    const api = await signedIn();

    const result = await api.delete<ErrorEnvelope>('/api/bookings/not-a-uuid');

    expect(result.status).toBe(404);
    expect(result.body.error.code).toBe('BOOKING_NOT_FOUND');
  });

  it('answers UNAUTHENTICATED without a session', async () => {
    const { id } = await booked('Guarded by a session');

    const result = await client().delete<ErrorEnvelope>(`/api/bookings/${id}`);

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a cancellation carrying a foreign Origin', async () => {
    const { api, id } = await booked('Guarded by origin');

    const result = await api.delete<ErrorEnvelope>(`/api/bookings/${id}`, {
      headers: { origin: 'https://evil.example' },
    });

    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe('FORBIDDEN');
  });
});
