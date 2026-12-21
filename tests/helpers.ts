import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { drizzle } from 'drizzle-orm/pglite';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { PGlite } from '@electric-sql/pglite';

import * as schema from '../server/src/db/schema.js';
import { runSeed } from '../server/src/db/seed.js';

// The tests run the same committed SQL migrations on an in-process Postgres
// (PGlite), then the same idempotent seed the production bootstrap applies:
// migrate → seed mirrors the startup sequence. hookTimeout on the suites
// must give the embedded instance time to boot (the lesson of the store
// backend project).
export const migrationsFolder = resolve(process.cwd(), 'drizzle');

export interface TestDb {
  client: PGlite;
  db: PgliteDatabase<typeof schema>;
}

export async function makeTestDb(): Promise<TestDb> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  await runSeed(db);
  return { client, db };
}

// A stub dist directory so createApp's fail-fast guard passes without the
// real frontend bundle.
export function makePublicDir(): string {
  const publicDir = mkdtempSync(join(tmpdir(), 'bp426-public-'));
  writeFileSync(join(publicDir, 'index.html'), '<!doctype html><html><body>spa-root</body></html>');
  return publicDir;
}
