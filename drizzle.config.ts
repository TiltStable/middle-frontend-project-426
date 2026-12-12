import { defineConfig } from 'drizzle-kit';

// Loaded by drizzle-kit generate on the developer machine only: it is a
// build-time tool, the runtime migrator reads the committed SQL instead.
export default defineConfig({
  dialect: 'postgresql',
  schema: './server/src/db/schema.ts',
  out: './drizzle',
});
