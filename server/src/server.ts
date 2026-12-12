import { createApp } from './app.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrator.js';
import { runSeed } from './db/seed.js';
import { loadEnv, readPort, readDatabaseUrl } from './env.js';

const DEFAULT_PORT = 8080;

// Startup sequence required by the course contract: apply migrations and
// the catalog seed first, then start listening. A missing or unreachable
// database fails the startup loudly instead of degrading the app.
async function startServer(): Promise<void> {
  loadEnv();
  const port = readPort(DEFAULT_PORT);
  const databaseUrl = readDatabaseUrl();

  const db = createDb(databaseUrl);
  await runMigrations(db);
  await runSeed(db);

  const app = createApp();
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`[server] listening on 0.0.0.0:${port}`);
}

startServer().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
