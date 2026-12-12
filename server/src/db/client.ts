import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';

import { readDatabaseUrl } from '../env.js';
import * as schema from './schema.js';

// One pool from the single DATABASE_URL source: locally it points at the
// docker compose container, in production at the managed database. The
// tests build their own handle on PGlite instead of calling this.
export function createDb(databaseUrl: string = readDatabaseUrl()) {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    // A silently dropping route (stale VPN, firewall DROP) would hang the
    // startup forever without a timeout; a refused one already fails fast.
    connectionTimeoutMillis: 10_000,
  });
  // An idle client that dies (postgres restart, network drop) makes the
  // pool emit 'error'; without a listener node crashes with an unhandled
  // event. pg itself evicts the dead client and reconnects on demand, so
  // logging is the right response, not swallowing or rethrowing.
  pool.on('error', (error: Error) => {
    console.error('[db] idle client error:', error.message);
  });
  return drizzle(pool, { schema });
}
