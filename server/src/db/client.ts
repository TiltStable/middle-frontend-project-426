import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import { readDatabaseUrl } from '../env.js';
import * as schema from './schema.js';

// One pool from the single DATABASE_URL source: locally it points at the
// docker compose container, in production at the managed database. The
// tests build their own handle on PGlite instead of calling this.
export function createDb(databaseUrl: string = readDatabaseUrl()) {
  const pool = new pg.Pool({ connectionString: databaseUrl });
  return drizzle(pool, { schema });
}
