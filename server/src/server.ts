import { createApp } from './app.js';
import { createDb } from './db/client.js';
import { ensureDatabase } from './db/ensure.js';
import { runMigrations } from './db/migrator.js';
import { runSeed } from './db/seed.js';
import { loadEnv, readPort, readDatabaseUrl, readSessionTtlDays } from './env.js';

const DEFAULT_PORT = 8080;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Startup sequence required by the course contract: make sure the target
// database exists, apply migrations and the catalog seed, then start
// listening. A missing or unreachable database fails the startup loudly
// instead of degrading the app.
async function startServer(): Promise<void> {
  loadEnv();
  const port = readPort(DEFAULT_PORT);
  const databaseUrl = readDatabaseUrl();
  const sessionTtlMs = readSessionTtlDays() * MS_PER_DAY;

  await ensureDatabase(databaseUrl);
  const db = createDb(databaseUrl);
  await runMigrations(db);
  await runSeed(db);

  const app = createApp({ db, sessionTtlMs });
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`[server] listening on 0.0.0.0:${port}`);
}

startServer().catch((error: unknown) => {
  // Wait for stderr to flush before exiting: a piped collector (CI) would
  // otherwise lose the message, and a live pool keeps the event loop busy,
  // so the process would not exit on its own.
  process.stderr.write(String(error) + '\n', () => process.exit(1));
});
