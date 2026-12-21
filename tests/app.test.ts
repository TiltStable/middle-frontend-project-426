import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../server/src/app.js';
import { readPort } from '../server/src/env.js';
import { makePublicDir, makeTestDb } from './helpers.js';

describe('app skeleton', () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  let client: Awaited<ReturnType<typeof makeTestDb>>['client'];

  beforeAll(async () => {
    const testDb = await makeTestDb();
    client = testDb.client;
    app = createApp({ db: testDb.db, publicDir: makePublicDir(), logger: false });
  }, 30000);

  afterAll(async () => {
    await app.close();
    await client.close();
  }, 30000);

  it('GET /api/health returns 200 {"status":"ok"}', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
  });

  it('GET /api/missing returns a JSON problem 404', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/missing' });

    expect(res.statusCode).toBe(404);
    const body = res.json();
    expect(body.status).toBe(404);
    expect(body.type).toBe('/problems/not-found');
    expect(typeof body.title).toBe('string');
  });

  it('GET /deep-link serves the SPA index.html', async () => {
    const res = await app.inject({ method: 'GET', url: '/deep-link' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('spa-root');
  });
});

describe('error handler branches', () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  let client: Awaited<ReturnType<typeof makeTestDb>>['client'];

  beforeAll(async () => {
    const testDb = await makeTestDb();
    client = testDb.client;
    app = createApp({ db: testDb.db, publicDir: makePublicDir(), logger: false });
    app.get('/api/boom', async () => {
      throw new Error('kaboom: secret internal detail');
    });
  }, 30000);

  afterAll(async () => {
    await app.close();
    await client.close();
  }, 30000);

  it('unexpected route errors answer a generic 500 problem without leaking details', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/boom' });

    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body.status).toBe(500);
    expect(body.type).toBe('/problems/internal-error');
    expect(body.title).toBe('Internal Server Error');
    expect(JSON.stringify(body)).not.toContain('kaboom');
  });

  it('framework JSON parser errors keep the full message in the problem title', async () => {
    // Malformed JSON is Fastify's own parser error: the whitelist echoes its
    // message instead of the fixed fallback title.
    const malformed = await app.inject({
      method: 'POST',
      url: '/api/users',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json().type).toBe('/problems/validation-error');
    // The wording may change between Fastify minors, so the test pins the
    // whitelist behavior, not the vendor text: echoed, not the fixed title.
    expect(malformed.json().title).not.toBe('Validation failed');
    expect(malformed.json().title.length).toBeGreaterThan(0);
  });
});

describe('loud guards', () => {
  let db: Awaited<ReturnType<typeof makeTestDb>>['db'];
  let client: Awaited<ReturnType<typeof makeTestDb>>['client'];

  beforeAll(async () => {
    const testDb = await makeTestDb();
    db = testDb.db;
    client = testDb.client;
  }, 30000);

  afterAll(async () => {
    await client.close();
  }, 30000);

  it('createApp fails fast when the public directory does not exist', () => {
    expect(() => createApp({ db, publicDir: join(tmpdir(), 'bp426-no-such-dir') })).toThrow(
      /Run "npm run build" first/,
    );
  });

  it('readPort rejects malformed values instead of coercing them', () => {
    process.env.PORT = '8080.5';
    expect(() => readPort(8080)).toThrow(/PORT must be an integer/);

    process.env.PORT = '8080abc';
    expect(() => readPort(8080)).toThrow(/PORT must be an integer/);

    process.env.PORT = '99999';
    expect(() => readPort(8080)).toThrow(/PORT must be an integer/);

    process.env.PORT = '3001';
    expect(readPort(8080)).toBe(3001);

    delete process.env.PORT;
    expect(readPort(8080)).toBe(8080);
  });
});
