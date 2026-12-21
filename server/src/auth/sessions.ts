import { randomBytes } from 'node:crypto';

import { eq } from 'drizzle-orm';

import type { AppDb } from '../db/types.js';
import * as schema from '../db/schema.js';

// One week by default; the deployment can tune it through SESSION_TTL_DAYS
// (read at startup, not here — this constant also backs the tests).
export const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// The cookie carries an opaque 256-bit random token; the row below is the
// source of truth. The token cannot be guessed or forged, so the cookie
// needs no signature.
export async function createSession(db: AppDb, userId: number): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await db.insert(schema.sessions).values({ id: token, userId });
  return token;
}

// Returns the userId for a live token, null for unknown and expired ones —
// indistinguishable to the caller. An expired row is deleted lazily; a
// failing cleanup must not turn a 401 into a 500.
export async function findActiveSession(
  db: AppDb,
  token: string,
  ttlMs: number = DEFAULT_SESSION_TTL_MS,
): Promise<number | null> {
  const [row] = await db
    .select({ userId: schema.sessions.userId, createdAt: schema.sessions.createdAt })
    .from(schema.sessions)
    .where(eq(schema.sessions.id, token))
    .limit(1);

  if (row === undefined) {
    return null;
  }

  const age = Date.now() - row.createdAt.getTime();
  if (age > ttlMs) {
    try {
      await deleteSession(db, token);
    } catch (error) {
      console.warn('[auth] expired session cleanup failed:', error);
    }
    return null;
  }

  return row.userId;
}

export async function deleteSession(db: AppDb, token: string): Promise<void> {
  await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
}
