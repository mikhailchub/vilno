// Applies the SQL migrations from drizzle/ in journal order. Runs inside the image as
// the one-shot `migrate` compose service, which gets DATABASE_URL from compose.yaml.
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { seed } from './seed';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required');
  }
  const pool = new Pool({ connectionString: url });
  try {
    await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
    await seed(pool);
  } finally {
    await pool.end();
  }
  console.log('migrations and seed applied');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
