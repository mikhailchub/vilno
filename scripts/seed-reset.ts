// Rebuilds the demo bookings around today, replacing the ones a previous run left behind.
// The demo data is written relative to the day it was seeded, so it ages: a week after the
// first start, "this week" in the grid is the week before. Runs as
// `docker compose run --rm migrate npm run db:seed:reset`, which is where DATABASE_URL and
// OFFICE_TZ come from. Only the seeded users lose their rows; an account the reviewer
// registered themselves is untouched.
import { Pool } from 'pg';

import { seed } from './seed';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required');
  }
  const pool = new Pool({ connectionString: url });
  try {
    await seed(pool, { force: true });
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
