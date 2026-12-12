import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { resolve } from 'node:path';

import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

import type * as schema from './schema.js';

type Db = NodePgDatabase<typeof schema>;

// Applies the committed SQL migrations. The folder is resolved from the
// working directory so it works the same from the repo root (npm start)
// and from the image (WORKDIR /app): migrations run at application start,
// never during the image build.
export async function runMigrations(db: Db): Promise<void> {
  const migrationsFolder = resolve(process.cwd(), 'drizzle');
  await migrate(db, { migrationsFolder });
  console.log('[db] migrations applied');
}
