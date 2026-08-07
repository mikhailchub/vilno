import { describe, expect, it } from 'vitest';

import type { ErrorEnvelope } from '@/contracts/error-codes';
import type { NotificationPollResult } from '@/contracts/notifications';
import type { Room } from '@/contracts/rooms';
import {
  addOfficeDays,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  type OfficeDate,
} from '@/domain/time';

import { client, confirmEmail, uniqueEmail, type Client } from './support/client';

// Bonus 7 over HTTP (§14, no. 7): the row is written exactly once, it is shown exactly once,
// and cancelling either of the two bookings takes it away.
//
// The poll fires for a booking that ends within NOTIFY_BEFORE_MINUTES of now, and nothing a
// client can send moves either end of that window: invariant 6 puts a booking's start in the
// future and invariant 3 gives it at least half an hour, so with the product default of ten
// minutes no booking this suite is allowed to create can ever be inside the horizon. The
// horizon is configuration, not a rule (the specification names the variable), so the suite
// reads what the stack under test is running with and books inside it. Where it is too
// narrow to reach a bookable day, the tests that need a live pair say so and skip rather than
// pretend; the CI job that owns this suite runs with a wide one.
const HORIZON_MINUTES = Number(process.env.NOTIFY_BEFORE_MINUTES ?? '10');
const HORIZON_DAYS = Math.floor(HORIZON_MINUTES / (24 * 60));
const HORIZON_REACHES_A_DAY = HORIZON_DAYS >= 2;

const PASSWORD = 'the-halls-of-alcinous';

/** How many office days ahead a booking may sit and still be inside the poll horizon. */
const REACH_DAYS = Math.max(1, HORIZON_DAYS - 1);

/**
 * The first hour on `date` where the room has two consecutive hours free, or null if it has
 * none. Asked of the room rather than guessed, because a guess is only as good as the
 * caller's knowledge of what is already there — and here that is seeded demo data plus every
 * pair this file booked earlier in the same run.
 */
async function firstFreeTwoHours(
  api: Client,
  room: string,
  date: OfficeDate,
): Promise<number | null> {
  const range = new URLSearchParams({
    from: officeMinuteOf(date, 9 * 60).toISOString(),
    to: officeMinuteOf(date, 19 * 60).toISOString(),
  });
  const schedule = await api.get<{ bookings: Array<{ startAt: string; endAt: string }> }>(
    `/api/rooms/${room}/bookings?${range}`,
  );
  expect(schedule.status, 'the room schedule').toBe(200);
  const taken = schedule.body.bookings.map((booking) => ({
    start: new Date(booking.startAt),
    end: new Date(booking.endAt),
  }));

  for (let hour = 9; hour + 2 <= 19; hour += 1) {
    const start = officeMinuteOf(date, hour * 60);
    const end = officeMinuteOf(date, (hour + 2) * 60);
    // The product's own half-open rule: touching is not taken.
    if (!taken.some((booking) => start < booking.end && booking.start < end)) return hour;
  }
  return null;
}

/**
 * A room, a day inside the horizon and ahead of now, and two free hours on it.
 *
 * The day still starts from a random anchor, so runs against a shared database do not queue
 * up on the same cell — that was always the point. What is no longer random is the hour: the
 * seven tests below each book a pair, and the suite only releases them in `afterAll`, so two
 * pairs that both guessed could land on one room and one day and the second one lost the
 * race with the first. That is what made this file fail roughly one run in six.
 */
async function freePairSlot(api: Client): Promise<{
  room: string;
  date: OfficeDate;
  hour: number;
}> {
  const room = await anyRoomId(api);
  const today = officeDateOf(nowUtc());
  const anchor = Math.floor(Math.random() * REACH_DAYS);

  for (let step = 0; step < REACH_DAYS; step += 1) {
    const date = addOfficeDays(today, 1 + ((anchor + step) % REACH_DAYS));
    const hour = await firstFreeTwoHours(api, room, date);
    if (hour !== null) return { room, date, hour };
  }

  throw new Error(`no free two-hour window in room ${room} within ${REACH_DAYS} office days`);
}

function at(date: OfficeDate, hour: number): string {
  return officeMinuteOf(date, hour * 60).toISOString();
}

async function signedUp(prefix: string): Promise<Client> {
  const api = client();
  const created = await api.post<{ verifyUrl?: string }>('/api/auth/register', {
    body: { name: 'Alcinous of Scheria', email: uniqueEmail(prefix), password: PASSWORD },
  });
  expect(created.status).toBe(201);
  expect(await confirmEmail(api, created.body.verifyUrl)).toBe(200);
  return api;
}

async function anyRoomId(api: Client): Promise<string> {
  const rooms = await api.get<{ rooms: Room[] }>('/api/rooms');
  const room = rooms.body.rooms[Math.floor(Math.random() * rooms.body.rooms.length)];
  expect(room, 'a seeded room').toBeDefined();
  return room!.id;
}

interface Pair {
  readonly reader: Client;
  readonly neighbour: Client;
  readonly bookingId: string;
  readonly nextBookingId: string;
  readonly title: string;
  /** The slot the pair sits on, so a test can put something back into it. */
  readonly room: string;
  readonly date: OfficeDate;
  readonly hour: number;
}

/**
 * The reader's booking, and somebody else's starting exactly where it ends — which is what
 * "the next slot is taken" means for half-open intervals (§5, invariant 8).
 */
async function bookedPair(withNeighbour = true): Promise<Pair> {
  const reader = await signedUp('alcinous');
  const neighbour = await signedUp('nausicaa');
  const { room, date, hour } = await freePairSlot(reader);
  const title = `Council of the Phaeacians ${crypto.randomUUID().slice(0, 8)}`;

  const mine = await reader.post<{ booking: { id: string } }>('/api/bookings', {
    body: { roomId: room, title, startAt: at(date, hour), endAt: at(date, hour + 1) },
  });
  expect(mine.status, 'the reader books the hour').toBe(201);

  let nextBookingId = '';
  if (withNeighbour) {
    const theirs = await neighbour.post<{ booking: { id: string } }>('/api/bookings', {
      body: {
        roomId: room,
        title: 'The ship is made ready',
        startAt: at(date, hour + 1),
        endAt: at(date, hour + 2),
      },
    });
    expect(theirs.status, 'the neighbour takes the next slot').toBe(201);
    nextBookingId = theirs.body.booking.id;
  }

  return {
    reader,
    neighbour,
    bookingId: mine.body.booking.id,
    nextBookingId,
    title,
    room,
    date,
    hour,
  };
}

const poll = (api: Client) => api.post<NotificationPollResult>('/api/me/notifications/poll');

describe('POST /api/me/notifications/poll', () => {
  it('needs a session: notifications belong to an account, not to a browser', async () => {
    const result = await client().post<ErrorEnvelope>('/api/me/notifications/poll');
    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('says nothing to a reader whose room is free straight after', async () => {
    const { reader } = await bookedPair(false);

    const result = await poll(reader);

    expect(result.status).toBe(200);
    expect(result.body.newItems).toEqual([]);
    expect(result.body.unreadCount).toBe(0);
  });
});

describe.skipIf(!HORIZON_REACHES_A_DAY)(
  'when a booking of the reader ends inside the poll horizon',
  () => {
    it('creates the notification once and hands it back only to the poll that made it', async () => {
      const { reader, title } = await bookedPair();

      const first = await poll(reader);
      expect(first.status).toBe(200);
      expect(first.body.newItems).toHaveLength(1);
      expect(first.body.newItems[0]?.payload.title).toBe(title);
      expect(first.body.unreadCount).toBe(1);

      // The regression the whole contract exists for: the second poll finds the row already
      // there, inserts nothing, and returns nothing to show. The count is unchanged, so the
      // notification is still unread — it simply is not news any more.
      const second = await poll(reader);
      expect(second.body.newItems).toEqual([]);
      expect(second.body.unreadCount).toBe(1);
    });

    it('never reaches the reader whose booking it is not', async () => {
      const { reader, neighbour } = await bookedPair();
      expect((await poll(reader)).body.newItems).toHaveLength(1);

      // The neighbour is the one taking the room, not the one leaving it.
      const theirs = await poll(neighbour);
      expect(theirs.body.newItems).toEqual([]);
      expect(theirs.body.unreadCount).toBe(0);
    });

    it('takes the notification away when the neighbouring booking is cancelled', async () => {
      const { reader, neighbour, nextBookingId } = await bookedPair();
      expect((await poll(reader)).body.unreadCount).toBe(1);

      expect((await neighbour.delete(`/api/bookings/${nextBookingId}`)).status).toBe(204);

      // Nothing polled for this and no code path had to remember it: the row is gone with
      // the booking it referenced, by the cascade in the schema.
      const after = await poll(reader);
      expect(after.body.newItems).toEqual([]);
      expect(after.body.unreadCount).toBe(0);
    });

    it('takes it away when the reader cancels their own booking', async () => {
      const { reader, bookingId } = await bookedPair();
      expect((await poll(reader)).body.unreadCount).toBe(1);

      expect((await reader.delete(`/api/bookings/${bookingId}`)).status).toBe(204);

      const after = await poll(reader);
      expect(after.body.newItems).toEqual([]);
      expect(after.body.unreadCount).toBe(0);
    });

    it('comes back when the freed slot is taken again, because the pair is a new one', async () => {
      const { reader, neighbour, nextBookingId, room, date, hour } = await bookedPair();
      expect((await poll(reader)).body.unreadCount).toBe(1);
      expect((await neighbour.delete(`/api/bookings/${nextBookingId}`)).status).toBe(204);
      expect((await poll(reader)).body.unreadCount).toBe(0);

      const third = await signedUp('euryalus');
      const retaken = await third.post('/api/bookings', {
        body: {
          roomId: room,
          title: 'The oars are counted',
          startAt: at(date, hour + 1),
          endAt: at(date, hour + 2),
        },
      });
      expect(retaken.status).toBe(201);

      // A different booking now takes the room, so the unique triple is a different one and
      // the reader is told again. That is correct: the situation really is new.
      const revived = await poll(reader);
      expect(revived.body.newItems).toHaveLength(1);
      expect(revived.body.unreadCount).toBe(1);
    });

    describe('POST /api/me/notifications/:id/read', () => {
      it('drops the unread count without removing the row from the panel', async () => {
        const { reader } = await bookedPair();
        const created = await poll(reader);
        const id = created.body.newItems[0]?.id;
        expect(id, 'the created notification').toBeDefined();

        expect((await reader.post(`/api/me/notifications/${id!}/read`)).status).toBe(204);

        const after = await poll(reader);
        expect(after.body.unreadCount).toBe(0);
        // Reading it twice is not an error: two tabs may both be open on the same row.
        expect((await reader.post(`/api/me/notifications/${id!}/read`)).status).toBe(204);
      });

      it("answers somebody else's notification exactly as it answers one that never was", async () => {
        const { reader, neighbour } = await bookedPair();
        const id = (await poll(reader)).body.newItems[0]?.id;
        expect(id, 'the created notification').toBeDefined();

        const stranger = await neighbour.post<ErrorEnvelope>(`/api/me/notifications/${id!}/read`);
        expect(stranger.status).toBe(404);
        expect(stranger.body.error.code).toBe('NOTIFICATION_NOT_FOUND');

        const nobodys = await reader.post<ErrorEnvelope>(
          `/api/me/notifications/${crypto.randomUUID()}/read`,
        );
        expect(nobodys.status).toBe(404);
        expect(nobodys.body.error.code).toBe('NOTIFICATION_NOT_FOUND');

        // And the reader's own is still theirs to read.
        expect((await reader.post(`/api/me/notifications/${id!}/read`)).status).toBe(204);
      });

      it('needs a session', async () => {
        const result = await client().post<ErrorEnvelope>(
          `/api/me/notifications/${crypto.randomUUID()}/read`,
        );
        expect(result.status).toBe(401);
        expect(result.body.error.code).toBe('UNAUTHENTICATED');
      });
    });
  },
);
