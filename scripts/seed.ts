import { hash } from '@node-rs/argon2';
import type { Pool, PoolClient } from 'pg';

import {
  addOfficeDays,
  nowUtc,
  officeDateOf,
  officeMinuteOf,
  officeWeek,
  toOfficeLocal,
  type OfficeDate,
} from '../src/domain/time';

interface SeedRoom {
  readonly slug: string;
  readonly nameEn: string;
  readonly nameUk: string;
  readonly floor: number;
  readonly capacity: number;
}

interface SeedUser {
  readonly name: string;
  readonly email: string;
  readonly password: string;
}

interface DemoBooking {
  readonly roomSlug: string;
  readonly userEmail: string;
  readonly title: string;
  readonly date: OfficeDate;
  readonly startMinute: number;
  readonly endMinute: number;
}

// The six stops make the first room selector feel like a small Odyssey while preserving
// the deliberately varied floors and capacities the filter needs to demonstrate itself.
export const SEED_ROOMS: readonly SeedRoom[] = [
  { slug: 'ithaca', nameEn: 'Ithaca', nameUk: 'Ітака', floor: 1, capacity: 4 },
  { slug: 'scheria', nameEn: 'Scheria', nameUk: 'Схерія', floor: 1, capacity: 10 },
  { slug: 'aeaea', nameEn: 'Aeaea', nameUk: 'Еея', floor: 2, capacity: 6 },
  { slug: 'ogygia', nameEn: 'Ogygia', nameUk: 'Огігія', floor: 2, capacity: 8 },
  { slug: 'troy', nameEn: 'Troy', nameUk: 'Троя', floor: 3, capacity: 12 },
  { slug: 'hades', nameEn: 'Hades', nameUk: 'Аїд', floor: 3, capacity: 20 },
];

export const SEED_USERS: readonly SeedUser[] = [
  {
    name: 'Odysseus of Ithaca',
    email: 'odysseus@vilno.test',
    password: 'wine-dark-sea-2026',
  },
  {
    name: 'Penelope of Ithaca',
    email: 'penelope@vilno.test',
    password: 'faithful-weaver-2026',
  },
];

const HASH_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

function required<T>(value: T | undefined, description: string): T {
  if (value === undefined) throw new Error(`seed could not resolve ${description}`);
  return value;
}

function demoBookings(now: Date): DemoBooking[] {
  const week = officeWeek(now);
  const monday = required(week[0], 'current Monday');
  const tuesday = required(week[1], 'current Tuesday');
  const thursday = required(week[3], 'current Thursday');
  const friday = required(week[4], 'current Friday');
  const nextMonday = addOfficeDays(monday, 7);
  const nextTuesday = addOfficeDays(tuesday, 7);
  const bookings: DemoBooking[] = [];

  // Thirty past rows make cursor pagination visible immediately: one per weekday for six
  // complete weeks, never overlapping because the date changes each time.
  for (let weeksAgo = 6; weeksAgo >= 1; weeksAgo -= 1) {
    const pastWeek = officeWeek(addOfficeDays(monday, -7 * weeksAgo));
    for (const date of pastWeek.slice(0, 5)) {
      bookings.push({
        roomSlug: 'ithaca',
        userEmail: weeksAgo % 2 === 0 ? SEED_USERS[0]!.email : SEED_USERS[1]!.email,
        title: 'Tales from the long voyage',
        date,
        startMinute: 9 * 60,
        endMinute: 9 * 60 + 30,
      });
    }
  }

  bookings.push(
    // The touching pair is deliberate: [10:00, 11:00) and [11:00, 12:00) may coexist.
    {
      roomSlug: 'ithaca',
      userEmail: SEED_USERS[0]!.email,
      title: 'Council before departure',
      date: monday,
      startMinute: 10 * 60,
      endMinute: 11 * 60,
    },
    {
      roomSlug: 'ithaca',
      userEmail: SEED_USERS[1]!.email,
      title: 'The loom after council',
      date: monday,
      startMinute: 11 * 60,
      endMinute: 12 * 60,
    },
    {
      roomSlug: 'aeaea',
      userEmail: SEED_USERS[1]!.email,
      title: "Circe's design review",
      date: tuesday,
      startMinute: 12 * 60,
      endMinute: 13 * 60,
    },
    {
      roomSlug: 'ogygia',
      userEmail: SEED_USERS[0]!.email,
      title: "Calypso's roadmap",
      date: thursday,
      startMinute: 14 * 60,
      endMinute: 15 * 60,
    },
    {
      roomSlug: 'troy',
      userEmail: SEED_USERS[1]!.email,
      title: 'Lessons from Troy',
      date: friday,
      startMinute: 15 * 60,
      endMinute: 16 * 60,
    },
    {
      roomSlug: 'hades',
      userEmail: SEED_USERS[0]!.email,
      title: 'Next-week voyage planning',
      date: nextMonday,
      startMinute: 10 * 60,
      endMinute: 11 * 60,
    },
    {
      roomSlug: 'scheria',
      userEmail: SEED_USERS[1]!.email,
      title: 'Phaeacian welcome',
      date: nextTuesday,
      startMinute: 15 * 60,
      endMinute: 16 * 60,
    },
  );

  const today = officeDateOf(now);
  const localNow = toOfficeLocal(now);
  if (localNow.weekday <= 5) {
    bookings.push(
      {
        roomSlug: 'scheria',
        userEmail: SEED_USERS[0]!.email,
        title: 'Morning assembly on Scheria',
        date: today,
        startMinute: 9 * 60,
        endMinute: 9 * 60 + 30,
      },
      {
        roomSlug: 'ogygia',
        userEmail: SEED_USERS[1]!.email,
        title: 'Midday island stand-up',
        date: today,
        startMinute: 12 * 60,
        endMinute: 12 * 60 + 30,
      },
      {
        roomSlug: 'troy',
        userEmail: SEED_USERS[0]!.email,
        title: 'Evening fleet sync',
        date: today,
        startMinute: 17 * 60,
        endMinute: 17 * 60 + 30,
      },
    );
  }

  // Four equal office-wall-time entries preview a recurring meeting before the series
  // table itself arrives with the recurring-booking bonus increment.
  for (let occurrence = 0; occurrence < 4; occurrence += 1) {
    bookings.push({
      roomSlug: 'aeaea',
      userEmail: SEED_USERS[0]!.email,
      title: `Voyage council ${occurrence + 1}/4`,
      date: addOfficeDays(tuesday, occurrence * 7),
      startMinute: 16 * 60,
      endMinute: 16 * 60 + 30,
    });
  }

  const minute = localNow.hour * 60 + localNow.minute;
  if (localNow.weekday <= 5 && 9 * 60 <= minute && minute < 19 * 60) {
    const startMinute = Math.floor(minute / 30) * 30;
    bookings.push({
      roomSlug: 'hades',
      userEmail: SEED_USERS[1]!.email,
      title: 'The voyage happening now',
      date: today,
      startMinute,
      endMinute: startMinute + 30,
    });
    // The pair the notification bonus is about (§11): a booking running now, and the room
    // taken by somebody else the moment it ends. Penelope is signed in when the bell fires,
    // NOTIFY_BEFORE_MINUTES before her half hour is up. Skipped when the follow-on slot
    // would fall outside the working window, because the seed never writes a row the
    // product's own invariants would refuse.
    if (startMinute + 60 <= 19 * 60) {
      bookings.push({
        roomSlug: 'hades',
        userEmail: SEED_USERS[0]!.email,
        title: 'Ship inspection',
        date: today,
        startMinute: startMinute + 30,
        endMinute: startMinute + 60,
      });
    }
  } else {
    console.log('current-time demo omitted: outside an office working day');
  }

  return bookings;
}

async function upsertRooms(client: PoolClient): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const room of SEED_ROOMS) {
    const result = await client.query<{ id: string }>(
      `INSERT INTO rooms (slug, name_en, name_uk, floor, capacity)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (slug) DO UPDATE SET
         name_en = EXCLUDED.name_en,
         name_uk = EXCLUDED.name_uk,
         floor = EXCLUDED.floor,
         capacity = EXCLUDED.capacity
       RETURNING id`,
      [room.slug, room.nameEn, room.nameUk, room.floor, room.capacity],
    );
    ids.set(room.slug, required(result.rows[0], `room ${room.slug}`).id);
  }
  return ids;
}

async function upsertUsers(client: PoolClient): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const user of SEED_USERS) {
    const passwordHash = await hash(user.password, HASH_OPTIONS);
    const result = await client.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, email_verified_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (email) DO UPDATE SET
         name = EXCLUDED.name,
         email_verified_at = COALESCE(users.email_verified_at, EXCLUDED.email_verified_at)
       RETURNING id`,
      [user.name, user.email, passwordHash],
    );
    ids.set(user.email, required(result.rows[0], `user ${user.email}`).id);
  }
  return ids;
}

async function seedBookings(
  client: PoolClient,
  roomIds: ReadonlyMap<string, string>,
  userIds: ReadonlyMap<string, string>,
): Promise<number> {
  const userIdList = [...userIds.values()];
  const existing = await client.query<{ present: boolean }>(
    'SELECT EXISTS (SELECT 1 FROM bookings WHERE user_id = ANY($1::uuid[])) AS present',
    [userIdList],
  );
  if (required(existing.rows[0], 'booking existence result').present) return 0;

  const bookings = demoBookings(nowUtc());
  for (const booking of bookings) {
    await client.query(
      `INSERT INTO bookings (room_id, user_id, title, start_at, end_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        required(roomIds.get(booking.roomSlug), `room id ${booking.roomSlug}`),
        required(userIds.get(booking.userEmail), `user id ${booking.userEmail}`),
        booking.title,
        officeMinuteOf(booking.date, booking.startMinute),
        officeMinuteOf(booking.date, booking.endMinute),
      ],
    );
  }
  return bookings.length;
}

/** Upserts stable entities; demo bookings are all-or-nothing and never replace reviewer data. */
export async function seed(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const roomIds = await upsertRooms(client);
    const userIds = await upsertUsers(client);
    const bookingCount = await seedBookings(client, roomIds, userIds);
    await client.query('COMMIT');
    console.log(
      `seed ready: ${SEED_ROOMS.length} rooms, ${SEED_USERS.length} users, ` +
        (bookingCount === 0 ? 'demo bookings preserved' : `${bookingCount} demo bookings created`),
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
