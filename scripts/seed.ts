import type { Pool } from 'pg';

interface SeedRoom {
  readonly slug: string;
  readonly nameEn: string;
  readonly nameUk: string;
  readonly floor: number;
  readonly capacity: number;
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

/** Upserts stable room slugs, so rerunning setup repairs demo labels without duplicating. */
export async function seed(pool: Pool): Promise<void> {
  for (const room of SEED_ROOMS) {
    await pool.query(
      `INSERT INTO rooms (slug, name_en, name_uk, floor, capacity)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (slug) DO UPDATE SET
         name_en = EXCLUDED.name_en,
         name_uk = EXCLUDED.name_uk,
         floor = EXCLUDED.floor,
         capacity = EXCLUDED.capacity`,
      [room.slug, room.nameEn, room.nameUk, room.floor, room.capacity],
    );
  }

  console.log(`seeded ${SEED_ROOMS.length} rooms`);
}
