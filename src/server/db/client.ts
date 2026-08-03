import 'server-only';

import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import { env } from '../env';
import * as schema from './schema';

// One pool for the process, created on first use rather than at import time: `next build`
// imports route modules to collect their config, and a build must not open a connection.
//
// The handle is parked on globalThis because the dev server re-evaluates modules on every
// edit; without it a morning of hot reloads would leave a pool per reload behind.
const cache = globalThis as typeof globalThis & {
  vilnoDb?: NodePgDatabase<typeof schema>;
};

export function db(): NodePgDatabase<typeof schema> {
  cache.vilnoDb ??= drizzle(new Pool({ connectionString: env().DATABASE_URL }), { schema });
  return cache.vilnoDb;
}
