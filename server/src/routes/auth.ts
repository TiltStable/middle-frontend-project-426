import { eq } from 'drizzle-orm';
import type { CookieSerializeOptions } from '@fastify/cookie';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { AppDb } from '../db/types.js';
import * as schema from '../db/schema.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  createSession,
  deleteSession,
  findActiveSession,
  DEFAULT_SESSION_TTL_MS,
} from '../auth/sessions.js';
import { emailTakenProblem, invalidCredentialsProblem, unauthorizedProblem } from '../problems.js';
import type { components } from '../../../shared/api-types.js';

type Credentials = components['schemas']['Credentials'];
type User = components['schemas']['User'];

export const COOKIE_NAME = 'sid';

const sessionCookie = (ttlMs: number): CookieSerializeOptions => ({
  httpOnly: true,
  // 'auto' attaches the Secure flag only over https: on plain http a
  // non-loopback host (the course checker harness, LAN previews) silently
  // drops a Secure cookie, so every reload signs the user out. Behind
  // Render's TLS-terminating proxy trustProxy restores the real scheme,
  // keeping production Secure.
  secure: 'auto',
  sameSite: 'lax',
  path: '/',
  maxAge: Math.round(ttlMs / 1000),
});

// Runs before the ajv schema validation: the normalized email makes
// " Ivan@Example.COM " and "ivan@example.com" the same account everywhere.
const normalizeEmail = async (request: FastifyRequest): Promise<void> => {
  const body = request.body as { email?: unknown } | null;
  if (body && typeof body.email === 'string') {
    body.email = body.email.trim().toLowerCase();
  }
};

// Drizzle 0.45 wraps driver errors in DrizzleQueryError (error.cause), while
// PGlite surfaces the SQLSTATE on the error itself; check both. Exported for
// the unit test that pins this dual detection.
export const uniqueViolation = (error: unknown): boolean => {
  const direct = (error as { code?: string } | null)?.code;
  const cause = (error as { cause?: { code?: string } | null })?.cause?.code;
  return direct === '23505' || cause === '23505';
};

// The account is the buyer: orders will reference it from the checkout step.
export function registerAuthRoutes(
  app: FastifyInstance,
  db: AppDb,
  sessionTtlMs: number = DEFAULT_SESSION_TTL_MS,
): void {
  const cookieOptions = sessionCookie(sessionTtlMs);

  app.post(
    '/api/users',
    {
      schema: { body: { $ref: 'Credentials#' } },
      preValidation: normalizeEmail,
    },
    async (request, reply) => {
      const { email, password } = request.body as Credentials;

      // Fast pre-check for a human-friendly 409; the UNIQUE constraint is
      // the real guarantee when two signups race.
      const [existing] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);
      if (existing !== undefined) {
        throw emailTakenProblem();
      }

      const passwordHash = await hashPassword(password);
      // Definite assignment assertion: the type system cannot see through
      // the transaction callback, the guard below covers the runtime case.
      let created!: { id: number; email: string };
      let token!: string;
      try {
        // One transaction: a user row without a session row would answer the
        // retry of a failed signup with a confusing 409. Both inserts commit
        // or roll back together.
        await db.transaction(async (tx) => {
          // No-arg returning(): the two-argument overload does not resolve
          // on the union of the two drizzle drivers the app is typed
          // against.
          const rows = await tx.insert(schema.users).values({ email, passwordHash }).returning();
          const row = rows[0];
          if (row === undefined) {
            throw new Error('insert into users returned no rows');
          }
          created = { id: row.id, email: row.email };
          token = await createSession(tx, created.id);
        });
      } catch (error) {
        if (uniqueViolation(error)) {
          throw emailTakenProblem();
        }
        throw error;
      }

      // Unreachable in practice: the callback above either assigned both or
      // threw, but the flow analysis cannot prove it — fail loud instead of
      // sending a half-built response.
      if (created === null || created === undefined || token === null || token === undefined) {
        throw new Error('signup transaction completed without creating a user');
      }

      reply.setCookie(COOKIE_NAME, token, cookieOptions);
      void reply.code(201).send({ id: String(created.id), email: created.email } satisfies User);
    },
  );

  app.post(
    '/api/session',
    {
      schema: { body: { $ref: 'Credentials#' } },
      preValidation: normalizeEmail,
    },
    async (request, reply) => {
      const { email, password } = request.body as Credentials;

      const [user] = await db
        .select({
          id: schema.users.id,
          email: schema.users.email,
          passwordHash: schema.users.passwordHash,
        })
        .from(schema.users)
        .where(eq(schema.users.email, email))
        .limit(1);

      // Unknown email burns the same scrypt cost as a wrong password, so
      // response timing cannot enumerate registered addresses.
      const storedHash = user?.passwordHash ?? (await hashPassword(password));
      const passwordMatches = await verifyPassword(password, storedHash);
      if (user === undefined || !passwordMatches) {
        throw invalidCredentialsProblem();
      }

      const token = await createSession(db, user.id);
      reply.setCookie(COOKIE_NAME, token, cookieOptions);
      void reply.code(200).send({ id: String(user.id), email: user.email } satisfies User);
    },
  );

  // Terminates the session on the server by deleting its row; clearing the
  // cookie alone would leave the token valid for a thief who copied it.
  // Idempotent: an anonymous caller still gets 204.
  app.delete('/api/session', async (request, reply) => {
    const token = request.cookies[COOKIE_NAME];
    if (typeof token === 'string' && token !== '') {
      await deleteSession(db, token);
    }
    reply.clearCookie(COOKIE_NAME, { path: '/' });
    void reply.code(204).send();
  });

  app.get('/api/me', async (request, reply) => {
    // The cookie is checked before any database access: an anonymous request
    // answers 401 even while the pool is cold.
    const token = request.cookies[COOKIE_NAME];
    if (typeof token !== 'string' || token === '') {
      throw unauthorizedProblem();
    }

    const userId = await findActiveSession(db, token, sessionTtlMs);
    if (userId === null) {
      throw unauthorizedProblem();
    }

    const [user] = await db
      .select({ id: schema.users.id, email: schema.users.email })
      .from(schema.users)
      .where(eq(schema.users.id, userId))
      .limit(1);
    if (user === undefined) {
      throw unauthorizedProblem();
    }

    void reply.code(200).send({ id: String(user.id), email: user.email } satisfies User);
  });
}
