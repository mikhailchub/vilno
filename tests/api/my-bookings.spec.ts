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

// The seeded demo user carries a deterministic block of past bookings (§11 seed script):
// one per weekday across six complete weeks, always at least a week before the current one,
// so it is in the past no matter what time of day the gate happens to run.
const DEMO_EMAIL = 'odysseus@vilno.test';
const DEMO_PASSWORD = 'wine-dark-sea-2026';
const SEEDED_PAST_TITLE = 'Tales from the long voyage';
const SEEDED_PAST_COUNT = 15;

interface MyBookingSummary {
  readonly id: string;
  readonly roomId: string;
  readonly roomNameEn: string;
  readonly roomNameUk: string;
  readonly title: string;
  readonly startAt: string;
  readonly endAt: string;
}

interface MyBookingsPayload {
  items: MyBookingSummary[];
  nextCursor: string | null;
}

interface RoomsPayload {
  rooms: Room[];
}

// Disjoint from bookings.spec.ts (40..4040) and concurrency.spec.ts (4100..8100): this suite
// creates its own bookings and must never fight either of them for the same room and slot.
const FIRST_DAY_AHEAD = 9000;
const DAY_SPREAD = 4000;
const runBase = FIRST_DAY_AHEAD + Math.floor(Math.random() * DAY_SPREAD);
let dayCursor = 0;

function freshOfficeDate(): OfficeDate {
  dayCursor += 1;
  return addOfficeDays(officeDateOf(nowUtc()), runBase + dayCursor);
}

function at(date: OfficeDate, hour: number, minute = 0): string {
  return officeMinuteOf(date, hour * 60 + minute).toISOString();
}

async function signedIn(name: string): Promise<Client> {
  const api = client();
  const created = await api.post<{ verifyUrl?: string }>('/api/auth/register', {
    body: { name, email: uniqueEmail(name.toLowerCase()), password: 'phaeacian-shoreline' },
  });
  expect(created.status).toBe(201);
  expect(await confirmEmail(api, created.body.verifyUrl)).toBe(200);
  return api;
}

async function demoUser(): Promise<Client> {
  const api = client();
  const login = await api.post('/api/auth/login', {
    body: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
  });
  expect(login.status).toBe(200);
  return api;
}

async function roomId(api: Client, slug = 'troy'): Promise<string> {
  const rooms = await api.get<RoomsPayload>('/api/rooms');
  const room = rooms.body.rooms.find((candidate) => candidate.slug === slug);
  expect(room, `seeded room ${slug}`).toBeDefined();
  return room!.id;
}

/** Walks every page by cursor until the server says there is nothing left. */
async function collectAll(
  api: Client,
  scope: 'upcoming' | 'past',
  limit: number,
): Promise<MyBookingSummary[]> {
  const collected: MyBookingSummary[] = [];
  let cursor: string | undefined;

  for (let guard = 0; guard < 20; guard += 1) {
    const search = new URLSearchParams({ scope, limit: String(limit) });
    if (cursor !== undefined) search.set('cursor', cursor);

    const page = await api.get<MyBookingsPayload>(`/api/me/bookings?${search}`);
    expect(page.status).toBe(200);
    expect(page.body.items.length).toBeLessThanOrEqual(limit);
    collected.push(...page.body.items);

    if (page.body.nextCursor === null) return collected;
    cursor = page.body.nextCursor;
  }

  throw new Error('too many pages: cursor pagination did not terminate');
}

describe('GET /api/me/bookings', () => {
  it('answers UNAUTHENTICATED without a session', async () => {
    const result = await client().get<ErrorEnvelope>('/api/me/bookings?scope=upcoming');

    expect(result.status).toBe(401);
    expect(result.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('answers VALIDATION_FAILED for a missing scope', async () => {
    const api = await signedIn('Arete');

    const result = await api.get<ErrorEnvelope>('/api/me/bookings');

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('answers VALIDATION_FAILED for a scope outside upcoming or past', async () => {
    const api = await signedIn('Alcinous');

    const result = await api.get<ErrorEnvelope>('/api/me/bookings?scope=sideways');

    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('VALIDATION_FAILED');
  });

  it("never lists another actor's bookings", async () => {
    const owner = await signedIn('Nausicaa');
    const stranger = await signedIn('Euryalus');
    const room = await roomId(owner);
    const date = freshOfficeDate();

    const created = await owner.post('/api/bookings', {
      body: {
        roomId: room,
        title: 'Only Nausicaa should see this',
        startAt: at(date, 10),
        endAt: at(date, 11),
      },
    });
    expect(created.status).toBe(201);

    const own = await owner.get<MyBookingsPayload>('/api/me/bookings?scope=upcoming');
    expect(own.body.items.map((item) => item.title)).toContain('Only Nausicaa should see this');

    const theirs = await stranger.get<MyBookingsPayload>('/api/me/bookings?scope=upcoming');
    expect(theirs.body.items.map((item) => item.title)).not.toContain(
      'Only Nausicaa should see this',
    );
  });

  it('paginates upcoming bookings by cursor, oldest start first, with no duplicates', async () => {
    const api = await signedIn('Telemachus');
    const room = await roomId(api);
    const titles = ['One', 'Two', 'Three', 'Four', 'Five'];

    for (const title of titles) {
      const date = freshOfficeDate();
      const result = await api.post('/api/bookings', {
        body: {
          roomId: room,
          title: `Search party ${title}`,
          startAt: at(date, 10),
          endAt: at(date, 11),
        },
      });
      expect(result.status).toBe(201);
    }

    const collected = await collectAll(api, 'upcoming', 2);
    const ours = collected.filter((item) => item.title.startsWith('Search party '));

    expect(new Set(ours.map((item) => item.id)).size).toBe(ours.length);
    expect(ours.map((item) => item.title)).toEqual(titles.map((title) => `Search party ${title}`));
  });

  it("paginates the demo user's past bookings by cursor, newest start first", async () => {
    const api = await demoUser();

    const collected = await collectAll(api, 'past', 7);
    const seeded = collected.filter((item) => item.title === SEEDED_PAST_TITLE);

    expect(seeded.length).toBeGreaterThanOrEqual(SEEDED_PAST_COUNT);
    expect(new Set(collected.map((item) => item.id)).size).toBe(collected.length);

    const starts = collected.map((item) => Date.parse(item.startAt));
    expect(starts).toEqual([...starts].sort((a, b) => b - a));
  });
});
