import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgliteDatabase } from 'drizzle-orm/pglite';

import type * as schema from './schema.js';

// The application talks to PostgreSQL through node-postgres in production;
// the tests build the same schema on PGlite. Both drizzle handles satisfy
// the same query surface, so routes accept this union (seed.ts compiles
// against it today).
export type AppDb = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;
