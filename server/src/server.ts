import { createApp } from './app';
import { loadEnv, readPort } from './env';

const DEFAULT_PORT = 8080;

async function startServer(): Promise<void> {
  loadEnv();
  const port = readPort(DEFAULT_PORT);
  const app = createApp();
  await app.listen({ port, host: '0.0.0.0' });
}

startServer().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
