import { describe, expect, it } from 'vitest';

import type { ErrorEnvelope } from '@/contracts/error-codes';
import type { Room } from '@/contracts/rooms';
import {
  addOfficeDays,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  type OfficeDate,
} from '@/domain/time';

import { client, confirmEmail, uniqueEmail, type Client } from './support/client';

interface RoomsPayload {
  rooms: Room[];
}

interface SchedulePayload {
  bookings: Array<{ id: string; title: string; startAt: string; authorName: string }>;
}

// Far enough ahead, and at a random offset, that no other run and no seeded row can be
// sitting on the cell these two requests fight over.
const RUN_DAY = 4100 + Math.floor(Math.random() * 4000);

function at(date: OfficeDate, hour: number): string {
  return officeMinuteOf(date, hour * 60).toISOString();
}

async function signedIn(name: string): Promise<Client> {
  const api = client();
  const created = await api.post<{ verifyUrl?: string }>('/api/auth/register', {
    body: { name, email: uniqueEmail(name.toLowerCase()), password: 'suitors-at-the-gate' },
  });
  expect(created.status).toBe(201);
  expect(await confirmEmail(api, created.body.verifyUrl)).toBe(200);
  return api;
}

async function roomId(api: Client): Promise<string> {
  const rooms = await api.get<RoomsPayload>('/api/rooms');
  const room = rooms.body.rooms.find((candidate) => candidate.slug === 'hades');
  expect(room, 'seeded room hades').toBeDefined();
  return room!.id;
}

describe('two requests racing for one slot', () => {
  it('lets exactly one through and leaves exactly one row behind', async () => {
    const [antinous, eurymachus] = await Promise.all([
      signedIn('Antinous'),
      signedIn('Eurymachus'),
    ]);
    const room = await roomId(antinous);
    const date = addOfficeDays(officeDateOf(nowUtc()), RUN_DAY);
    const body = {
      roomId: room,
      title: 'The contest of the bow',
      startAt: at(date, 15),
      endAt: at(date, 16),
    };

    // Both pass the pre-flight check — neither can see a row the other has not written yet —
    // so it is the exclusion constraint, not the application, that decides this (§7).
    const [first, second] = await Promise.all([
      antinous.post<ErrorEnvelope>('/api/bookings', { body }),
      eurymachus.post<ErrorEnvelope>('/api/bookings', { body }),
    ]);

    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const refused = first.status === 409 ? first : second;
    expect(refused.body.error.code).toBe('SLOT_TAKEN');

    const range = new URLSearchParams({ from: at(date, 9), to: at(date, 19) });
    const schedule = await antinous.get<SchedulePayload>(`/api/rooms/${room}/bookings?${range}`);
    const stored = schedule.body.bookings.filter(
      (booking) => booking.startAt === at(date, 15) && booking.title === body.title,
    );

    expect(stored).toHaveLength(1);
    expect(['Antinous', 'Eurymachus']).toContain(stored[0]!.authorName);
  });
});
