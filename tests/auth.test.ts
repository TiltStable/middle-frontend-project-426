import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createApp } from '../server/src/app.js';
import { hashPassword, verifyPassword } from '../server/src/auth/password.js';
import { DEFAULT_SESSION_TTL_MS } from '../server/src/auth/sessions.js';
import { uniqueViolation } from '../server/src/routes/auth.js';
import * as schema from '../server/src/db/schema.js';
import { makePublicDir, makeTestDb } from './helpers.js';

describe('auth', () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  let client: Awaited<ReturnType<typeof makeTestDb>>['client'];
  let db: Awaited<ReturnType<typeof makeTestDb>>['db'];

  beforeAll(async () => {
    const testDb = await makeTestDb();
    client = testDb.client;
    db = testDb.db;
    app = createApp({ db, publicDir: makePublicDir(), logger: false });
  }, 30000);

  afterAll(async () => {
    await app.close();
    await client.close();
  }, 30000);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sidFrom = (response: { headers: Record<string, unknown> }): string => {
    const raw = response.headers['set-cookie'];
    const header = (Array.isArray(raw) ? raw : [raw]).join(';');
    const match = /sid=([^;]+)/.exec(header);
    if (match === null) {
      throw new Error(`no sid cookie in the response: ${header}`);
    }
    return match[1] ?? '';
  };

  const signup = (email: string, password: string) =>
    app.inject({ method: 'POST', url: '/api/users', payload: { email, password } });

  const login = (email: string, password: string) =>
    app.inject({ method: 'POST', url: '/api/session', payload: { email, password } });

  const me = (cookie?: string) =>
    app.inject({
      method: 'GET',
      url: '/api/me',
      ...(cookie === undefined ? {} : { headers: { cookie: `sid=${cookie}` } }),
    });

  it('answers 201 with a User, opens a session, and never exposes the password', async () => {
    const response = await signup('ivan@example.com', 'secret1');

    expect(response.statusCode).toBe(201);
    const user = response.json();
    expect(user.email).toBe('ivan@example.com');
    expect(typeof user.id).toBe('string');
    expect(response.body).not.toContain('secret1');

    const rawCookie = response.headers['set-cookie'];
    const cookie = (Array.isArray(rawCookie) ? rawCookie : [rawCookie]).join(';').toLowerCase();
    expect(cookie).toMatch(/httponly/);
    // secure:'auto' omits the flag over plain http: a Secure cookie is
    // silently dropped by browsers on non-loopback http hosts, which would
    // sign the user out on every reload. The https branch below proves the
    // flag returns once a proxy reports the real scheme.
    expect(cookie).not.toMatch(/secure/);
    expect(cookie).toMatch(/samesite=lax/);
    expect(cookie).toMatch(/path=\//);
    expect(cookie).toMatch(/max-age=604800/);

    const httpsSignup = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: { 'x-forwarded-proto': 'https' },
      payload: { email: 'ivan-https@example.com', password: 'secret1' },
    });
    expect(httpsSignup.statusCode).toBe(201);
    const httpsRaw = httpsSignup.headers['set-cookie'];
    const httpsCookie = (Array.isArray(httpsRaw) ? httpsRaw : [httpsRaw]).join(';').toLowerCase();
    expect(httpsCookie).toMatch(/secure/);
  });

  it('stores the password only as a scrypt hash that verifies', async () => {
    const [row] = await db
      .select({ passwordHash: schema.users.passwordHash })
      .from(schema.users)
      .where(eq(schema.users.email, 'ivan@example.com'));
    expect(row).toBeDefined();

    const hash = row?.passwordHash ?? '';
    expect(hash).toMatch(/^scrypt:\d+:\d+:\d+:[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(hash).not.toContain('secret1');
    await expect(verifyPassword('secret1', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong password', hash)).resolves.toBe(false);
  });

  it('rejects an already registered email with 409', async () => {
    const response = await signup('ivan@example.com', 'another-secret');

    expect(response.statusCode).toBe(409);
    expect(response.json().type).toBe('/problems/email-taken');
    expect(typeof response.json().title).toBe('string');
  });

  it('normalizes the email before the uniqueness checks', async () => {
    // The stored email is ivan@example.com; the decorated variant is the
    // same account, so the pre-check answers 409 with the normalized value.
    const decorated = await signup(' Ivan@Example.COM ', 'secret1');
    expect(decorated.statusCode).toBe(409);

    // A different address passes through normalization on signup.
    const upper = await signup('BILL@example.com', 'secret2');
    expect(upper.statusCode).toBe(201);
    expect(upper.json().email).toBe('bill@example.com');
  });

  it('rejects malformed credentials with 400 validation problems', async () => {
    const notEmail = await signup('not-an-email', 'secret1');
    expect(notEmail.statusCode).toBe(400);
    expect(notEmail.json().type).toBe('/problems/validation-error');

    const shortPassword = await signup('short@example.com', '123');
    expect(shortPassword.statusCode).toBe(400);
    expect(shortPassword.json().type).toBe('/problems/validation-error');

    const missingPassword = await signup('missing@example.com', '');
    expect(missingPassword.statusCode).toBe(400);
  });

  it('round-trips a freshly produced hash', async () => {
    const hash = await hashPassword('round-trip-secret');
    await expect(verifyPassword('round-trip-secret', hash)).resolves.toBe(true);
    await expect(verifyPassword('other-secret', hash)).resolves.toBe(false);
  });

  it('fails closed on corrupted stored hashes', async () => {
    const salt = 'a'.repeat(32);
    const hash = 'b'.repeat(128);
    const corrupted = [
      'scrypt:16384:8:1:zzzz:' + hash, // non-hex salt
      `scrypt:16384:8:1:${salt}:` + 'c'.repeat(64), // hash shorter than 64 bytes
      `scrypt:16384:8:1:${salt}`, // missing hash segment
      `pbkdf2:16384:8:1:${salt}:${hash}`, // wrong prefix
      `scrypt:0:8:1:${salt}:${hash}`, // invalid cost N
      `scrypt:16384:8:1:${salt}:${hash}:extra`, // extra segment
    ];

    for (const stored of corrupted) {
      await expect(verifyPassword('secret1', stored)).resolves.toBe(false);
    }
  });

  it('logs a registered user in and opens a fresh session', async () => {
    const response = await login('ivan@example.com', 'secret1');

    expect(response.statusCode).toBe(200);
    expect(response.json().email).toBe('ivan@example.com');
    expect(sidFrom(response)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects a wrong password with 401 invalid-credentials', async () => {
    const response = await login('ivan@example.com', 'totally-wrong');

    expect(response.statusCode).toBe(401);
    expect(response.json().type).toBe('/problems/invalid-credentials');
  });

  it('answers unknown emails with the same 401 problem', async () => {
    const response = await login('ghost@example.com', 'whatever-pass');

    expect(response.statusCode).toBe(401);
    expect(response.json().type).toBe('/problems/invalid-credentials');
    expect(response.json().title).toBe('Invalid email or password');
  });

  it('runs the full lifecycle: anon me, signup, me, logout kills the session, logout again', async () => {
    const anon = await me();
    expect(anon.statusCode).toBe(401);
    expect(anon.json().type).toBe('/problems/unauthorized');

    const registered = await signup('marta@example.com', 'marta-secret');
    expect(registered.statusCode).toBe(201);
    const sid = sidFrom(registered);

    const profile = await me(sid);
    expect(profile.statusCode).toBe(200);
    expect(profile.json().email).toBe('marta@example.com');

    const signout = await app.inject({
      method: 'DELETE',
      url: '/api/session',
      headers: { cookie: `sid=${sid}` },
    });
    expect(signout.statusCode).toBe(204);

    // The server deleted the session row: the old token no longer works.
    const afterSignout = await me(sid);
    expect(afterSignout.statusCode).toBe(401);

    const anonymousSignout = await app.inject({ method: 'DELETE', url: '/api/session' });
    expect(anonymousSignout.statusCode).toBe(204);
  });

  it('closes a session whose server-side TTL has expired', async () => {
    const loginResponse = await signup('olga@example.com', 'olga-secret');
    const sid = sidFrom(loginResponse);

    await client.query("UPDATE sessions SET created_at = now() - interval '8 days' WHERE id = $1", [
      sid,
    ]);

    const expired = await me(sid);
    expect(expired.statusCode).toBe(401);
    expect(expired.json().type).toBe('/problems/unauthorized');

    const left = await client.query('SELECT count(*)::int AS n FROM sessions WHERE id = $1', [sid]);
    expect((left.rows[0] as { n: number } | undefined)?.n).toBe(0);
  });

  it('keeps answering 401 when the expired-session cleanup fails', async () => {
    const loginResponse = await signup('petr@example.com', 'petr-secret');
    const sid = sidFrom(loginResponse);

    await client.query(
      "UPDATE sessions SET created_at = now() - interval '30 days' WHERE id = $1",
      [sid],
    );

    // Throwing synchronously inside deleteSession exercises the catch in
    // findActiveSession deterministically (a rejected promise from the spy
    // would break the query builder chain instead).
    vi.spyOn(db, 'delete').mockImplementationOnce(() => {
      throw new Error('flaky cleanup');
    });
    const response = await me(sid);
    expect(response.statusCode).toBe(401);
  });

  it('pins the unique-violation detection for both error shapes', () => {
    expect(DEFAULT_SESSION_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);

    expect(uniqueViolation(Object.assign(new Error('direct'), { code: '23505' }))).toBe(true);
    expect(
      uniqueViolation(
        new Error('drizzle-wrapped', {
          cause: Object.assign(new Error('driver'), { code: '23505' }),
        }),
      ),
    ).toBe(true);
    expect(uniqueViolation(Object.assign(new Error('other'), { code: '42P01' }))).toBe(false);
    expect(uniqueViolation(new Error('plain'))).toBe(false);
  });
});
