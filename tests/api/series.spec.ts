import { describe, expect, it } from 'vitest';

import type { ErrorEnvelope } from '@/contracts/error-codes';
import { MAX_SERIES_OCCURRENCES, MIN_SERIES_OCCURRENCES } from '@/contracts/limits';
import type { Room } from '@/contracts/rooms';
import {
  addOfficeDays,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  type OfficeDate,
} from '@/domain/time';

import { BASE_URL, client, confirmEmail, uniqueEmail, type Client } from './support/client';

interface SeriesPayload {
  seriesId: string;
  bookings: Array<{ id: string; title: string; startAt: string; endAt: string; seriesId: string }>;
}

interface BookingPayload {
  booking: { id: string; startAt: string; seriesId: string | null };
}

interface RoomsPayload {
  rooms: Room[];
}

interface SchedulePayload {
  bookings: Array<{ id: string; title: string; startAt: string; seriesId: string | null }>;
}

interface MyBookingsPayload {
  items: Array<{
    id: string;
    title: string;
    startAt: string;
    series: { id: string; position: number | null; total: number; following: number } | null;
  }>;
}

// A series occupies twelve consecutive Tuesdays at most, so each test takes a Tuesday far
// enough ahead — and at a random offset for the run — that no earlier run and no seeded row
// can be sitting on any of them.
const FIRST_DAY_AHEAD = 8000;
const DAY_SPREAD = 4000;
const runBase = FIRST_DAY_AHEAD + Math.floor(Math.random() * DAY_SPREAD);
let dayCursor = 0;

/** A fresh weekday nobody else in this run will touch, plus its next twelve weeks. */
function freshOfficeDate(): OfficeDate {
  dayCursor += 1;
  // 91 days apart: thirteen weeks, one more than the longest series can reach.
  return addOfficeDays(officeDateOf(nowUtc()), runBase + dayCursor * 91);
}

function weekAfter(date: OfficeDate, weeks: number): OfficeDate {
  return addOfficeDays(date, weeks * 7);
}

/** An office wall time on that day, as the ISO instant the API expects. */
function at(date: OfficeDate, hour: number, minute = 0): string {
  return officeMinuteOf(date, hour * 60 + minute).toISOString();
}

async function signedIn(name = 'Telemachus'): Promise<Client> {
  const api = client();
  const created = await api.post<{ verifyUrl?: string }>('/api/auth/register', {
    body: { name, email: uniqueEmail(name.toLowerCase()), password: 'the-suitors-linger' },
  });
  expect(created.status).toBe(201);
  expect(await confirmEmail(api, created.body.verifyUrl)).toBe(200);
  return api;
}

async function roomId(api: Client, slug = 'ogygia'): Promise<string> {
  const rooms = await api.get<RoomsPayload>('/api/rooms');
  const room = rooms.body.rooms.find((candidate) => candidate.slug === slug);
  expect(room, `seeded room ${slug}`).toBeDefined();
  return room!.id;
}

/** Every booking the room holds on one office day, whatever wrote it. */
async function bookingsOn(api: Client, room: string, date: OfficeDate) {
  const range = new URLSearchParams({ from: at(date, 9), to: at(date, 19) });
  const schedule = await api.get<SchedulePayload>(`/api/rooms/${room}/bookings?${range}`);
  expect(schedule.status).toBe(200);
  return schedule.body.bookings;
}

describe('POST /api/bookings/series', () => {
  it('creates every occurrence under one series id, a week apart', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const first = freshOfficeDate();

    const result = await api.post<SeriesPayload>('/api/bookings/series', {
      body: {
        roomId: room,
        title: 'Sprint review',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 8,
      },
    });

    expect(result.status).toBe(201);
    expect(result.body.bookings).toHaveLength(8);
    expect(new Set(result.body.bookings.map((booking) => booking.seriesId))).toEqual(
      new Set([result.body.seriesId]),
    );

    const starts = result.body.bookings.map((booking) => booking.startAt).sort();
    expect(starts).toEqual(
      Array.from({ length: 8 }, (_unused, week) => at(weekAfter(first, week), 10)),
    );
  });

  it('puts every occurrence in the schedule the grid reads', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const first = freshOfficeDate();

    const created = await api.post<SeriesPayload>('/api/bookings/series', {
      body: {
        roomId: room,
        title: 'Council of the winds',
        startAt: at(first, 13),
        endAt: at(first, 14),
        occurrences: 3,
      },
    });
    expect(created.status).toBe(201);

    for (const week of [0, 1, 2]) {
      const onDay = await bookingsOn(api, room, weekAfter(first, week));
      expect(onDay).toContainEqual(
        expect.objectContaining({
          title: 'Council of the winds',
          startAt: at(weekAfter(first, week), 13),
          seriesId: created.body.seriesId,
        }),
      );
    }
  });

  // The refusal policy of §14, no. 8: whole or nothing, and the answer names the dates.
  it('refuses the whole series when one date is taken, and stores none of it', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const first = freshOfficeDate();
    const blocked = weekAfter(first, 2);

    const blocker = await api.post<BookingPayload>('/api/bookings', {
      body: {
        roomId: room,
        title: 'Delphi retro',
        startAt: at(blocked, 10),
        endAt: at(blocked, 11),
      },
    });
    expect(blocker.status).toBe(201);

    const refused = await api.post<ErrorEnvelope>('/api/bookings/series', {
      body: {
        roomId: room,
        title: 'Sprint review',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 8,
      },
    });

    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('SLOT_TAKEN');
    expect(refused.body.error.conflicts).toEqual([
      { officeDate: blocked, startAt: at(blocked, 10), title: 'Delphi retro' },
    ]);

    // Nothing was written: not the seven dates that were free, and not a series row that
    // could later be counted from. The one booking on screen is the blocker.
    for (const week of Array.from({ length: 8 }, (_unused, index) => index)) {
      const titles = (await bookingsOn(api, room, weekAfter(first, week))).map(
        (booking) => booking.title,
      );
      expect(titles).not.toContain('Sprint review');
    }
    expect((await bookingsOn(api, room, blocked)).filter((b) => b.seriesId !== null)).toEqual([]);
  });

  it('lists every conflicting date, not only the first', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const first = freshOfficeDate();
    const [second, fifth] = [weekAfter(first, 1), weekAfter(first, 4)];

    for (const [date, title] of [
      [second, 'Delphi retro'],
      [fifth, 'Board call'],
    ] as const) {
      const blocker = await api.post<BookingPayload>('/api/bookings', {
        body: { roomId: room, title, startAt: at(date, 10), endAt: at(date, 11) },
      });
      expect(blocker.status).toBe(201);
    }

    const refused = await api.post<ErrorEnvelope>('/api/bookings/series', {
      body: {
        roomId: room,
        title: 'Sprint review',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 6,
      },
    });

    expect(refused.status).toBe(409);
    expect(refused.body.error.conflicts?.map((conflict) => conflict.officeDate)).toEqual([
      second,
      fifth,
    ]);
  });

  it('accepts a series that only touches an existing booking', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const first = freshOfficeDate();

    const touching = await api.post<BookingPayload>('/api/bookings', {
      body: { roomId: room, title: 'The loom before', startAt: at(first, 9), endAt: at(first, 10) },
    });
    expect(touching.status).toBe(201);

    const created = await api.post<SeriesPayload>('/api/bookings/series', {
      body: {
        roomId: room,
        title: 'Sprint review',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 4,
      },
    });

    expect(created.status).toBe(201);
  });

  describe('refuses a count the contract does not allow', () => {
    it.each([
      ['one occurrence', MIN_SERIES_OCCURRENCES - 1],
      ['thirteen occurrences', MAX_SERIES_OCCURRENCES + 1],
    ])('answers VALIDATION_FAILED for %s', async (_case, occurrences) => {
      const api = await signedIn();
      const first = freshOfficeDate();

      const result = await api.post<ErrorEnvelope>('/api/bookings/series', {
        body: {
          roomId: await roomId(api),
          title: 'Out of bounds',
          startAt: at(first, 10),
          endAt: at(first, 11),
          occurrences,
        },
      });

      expect(result.status).toBe(400);
      expect(result.body.error.code).toBe('VALIDATION_FAILED');
      expect(Object.keys(result.body.error.fieldErrors ?? {})).toContain('occurrences');
    });
  });

  // A broken anchor is a broken single booking: the message belongs under the field that
  // caused it, and there is no list of dates, because every date has the same problem.
  it('answers with a field error when the first occurrence itself breaks a rule', async () => {
    const api = await signedIn();
    const first = freshOfficeDate();

    const result = await api.post<ErrorEnvelope>('/api/bookings/series', {
      body: {
        roomId: await roomId(api),
        title: 'Before the doors open',
        startAt: at(first, 8, 30),
        endAt: at(first, 9, 30),
        occurrences: 4,
      },
    });

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('OUTSIDE_WORKING_HOURS');
    expect(result.body.error.fieldErrors?.startAt).toBeDefined();
    expect(result.body.error.conflicts).toBeUndefined();
  });

  it('answers ROOM_NOT_FOUND for a room that does not exist', async () => {
    const api = await signedIn();
    const first = freshOfficeDate();

    const result = await api.post<ErrorEnvelope>('/api/bookings/series', {
      body: {
        roomId: '11111111-1111-4111-8111-111111111111',
        title: 'Nowhere, weekly',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 4,
      },
    });

    expect(result.status).toBe(404);
    expect(result.body.error.code).toBe('ROOM_NOT_FOUND');
  });

  it('answers UNAUTHENTICATED without a session', async () => {
    const first = freshOfficeDate();

    const result = await client().post<ErrorEnvelope>('/api/bookings/series', {
      body: {
        roomId: '11111111-1111-4111-8111-111111111111',
        title: 'Anonymous, weekly',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 4,
      },
    });

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a creation carrying a foreign Origin', async () => {
    const api = await signedIn();
    const first = freshOfficeDate();

    const result = await api.post<ErrorEnvelope>('/api/bookings/series', {
      headers: { origin: 'https://evil.example' },
      body: {
        roomId: await roomId(api),
        title: 'Cross site, weekly',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 4,
      },
    });

    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe('FORBIDDEN');
  });

  it('lets exactly one of two identical series requests through', async () => {
    const [odysseus, penelope] = await Promise.all([signedIn('Odysseus'), signedIn('Penelope')]);
    const room = await roomId(odysseus);
    const first = freshOfficeDate();
    const body = {
      roomId: room,
      title: 'The contest of the bow',
      startAt: at(first, 15),
      endAt: at(first, 16),
      occurrences: 4,
    };

    // Both clear the pre-flight — neither can see rows the other has not written yet — so
    // the exclusion constraint decides, and the loser rolls back its whole series (§7).
    const [one, two] = await Promise.all([
      odysseus.post<ErrorEnvelope>('/api/bookings/series', { body }),
      penelope.post<ErrorEnvelope>('/api/bookings/series', { body }),
    ]);

    expect([one.status, two.status].sort()).toEqual([201, 409]);
    expect((one.status === 409 ? one : two).body.error.code).toBe('SLOT_TAKEN');

    for (const week of [0, 1, 2, 3]) {
      const onDay = await bookingsOn(odysseus, room, weekAfter(first, week));
      expect(onDay.filter((booking) => booking.title === body.title)).toHaveLength(1);
    }
  });
});

describe('DELETE /api/bookings/:id?scope=', () => {
  async function series(count: number): Promise<{
    api: Client;
    room: string;
    first: OfficeDate;
    occurrences: SeriesPayload['bookings'];
  }> {
    const api = await signedIn();
    const room = await roomId(api);
    const first = freshOfficeDate();

    const created = await api.post<SeriesPayload>('/api/bookings/series', {
      body: {
        roomId: room,
        title: 'Sprint review',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: count,
      },
    });
    expect(created.status).toBe(201);

    return {
      api,
      room,
      first,
      occurrences: [...created.body.bookings].sort((a, b) => a.startAt.localeCompare(b.startAt)),
    };
  }

  it('takes the occurrence and everything after it, and leaves what came before', async () => {
    const { api, room, first, occurrences } = await series(8);
    const third = occurrences[2]!;

    const result = await api.delete(`/api/bookings/${third.id}?scope=series`);
    expect(result.status).toBe(204);

    for (const week of [0, 1]) {
      const titles = (await bookingsOn(api, room, weekAfter(first, week))).map((b) => b.title);
      expect(titles, `week ${week} is before the one cancelled`).toContain('Sprint review');
    }
    for (const week of [2, 3, 4, 5, 6, 7]) {
      const titles = (await bookingsOn(api, room, weekAfter(first, week))).map((b) => b.title);
      expect(titles, `week ${week} is the one cancelled or after it`).not.toContain(
        'Sprint review',
      );
    }
  });

  it('takes only the one occurrence without a scope', async () => {
    const { api, room, first, occurrences } = await series(4);

    const result = await api.delete(`/api/bookings/${occurrences[1]!.id}`);
    expect(result.status).toBe(204);

    for (const week of [0, 2, 3]) {
      const titles = (await bookingsOn(api, room, weekAfter(first, week))).map((b) => b.title);
      expect(titles).toContain('Sprint review');
    }
    const cancelled = (await bookingsOn(api, room, weekAfter(first, 1))).map((b) => b.title);
    expect(cancelled).not.toContain('Sprint review');
  });

  it('refuses a foreign series entirely, and it stays booked', async () => {
    const { room, first, occurrences } = await series(3);
    const stranger = await signedIn('Eurycleia');

    const result = await stranger.delete<ErrorEnvelope>(
      `/api/bookings/${occurrences[0]!.id}?scope=series`,
    );
    expect(result.status).toBe(403);
    expect(result.body.error.code).toBe('FORBIDDEN');

    for (const week of [0, 1, 2]) {
      const titles = (await bookingsOn(stranger, room, weekAfter(first, week))).map((b) => b.title);
      expect(titles).toContain('Sprint review');
    }
  });

  it('treats an unreadable scope as the narrow one', async () => {
    const { api, room, first, occurrences } = await series(3);

    const result = await api.delete(`/api/bookings/${occurrences[0]!.id}?scope=everything`);
    expect(result.status).toBe(204);

    for (const week of [1, 2]) {
      const titles = (await bookingsOn(api, room, weekAfter(first, week))).map((b) => b.title);
      expect(titles).toContain('Sprint review');
    }
  });

  it('accepts our own Origin on a series cancellation', async () => {
    const { api, occurrences } = await series(2);

    const result = await api.delete(`/api/bookings/${occurrences[0]!.id}?scope=series`, {
      headers: { origin: new URL(BASE_URL).origin },
    });

    expect(result.status).toBe(204);
  });
});

describe('GET /api/me/bookings with a series', () => {
  it('says where each occurrence sits and how many are still ahead of it', async () => {
    const api = await signedIn();
    const room = await roomId(api);
    const first = freshOfficeDate();

    const created = await api.post<SeriesPayload>('/api/bookings/series', {
      body: {
        roomId: room,
        title: 'Sprint review',
        startAt: at(first, 10),
        endAt: at(first, 11),
        occurrences: 5,
      },
    });
    expect(created.status).toBe(201);

    const page = await api.get<MyBookingsPayload>('/api/me/bookings?scope=upcoming&limit=50');
    expect(page.status).toBe(200);
    const mine = page.body.items
      .filter((item) => item.series?.id === created.body.seriesId)
      .sort((a, b) => a.startAt.localeCompare(b.startAt));

    expect(mine).toHaveLength(5);
    expect(mine.map((item) => item.series?.position)).toEqual([1, 2, 3, 4, 5]);
    expect(mine.map((item) => item.series?.total)).toEqual([5, 5, 5, 5, 5]);
    expect(mine.map((item) => item.series?.following)).toEqual([4, 3, 2, 1, 0]);
  });

  it('leaves an ordinary booking without a series', async () => {
    const api = await signedIn();
    const first = freshOfficeDate();

    const created = await api.post<BookingPayload>('/api/bookings', {
      body: {
        roomId: await roomId(api),
        title: 'Just the once',
        startAt: at(first, 12),
        endAt: at(first, 13),
      },
    });
    expect(created.status).toBe(201);
    expect(created.body.booking.seriesId).toBeNull();

    const page = await api.get<MyBookingsPayload>('/api/me/bookings?scope=upcoming&limit=50');
    const row = page.body.items.find((item) => item.id === created.body.booking.id);
    expect(row?.series).toBeNull();
  });
});
