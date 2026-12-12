import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/src/app.js';
import { readPort } from '../server/src/env.js';

function makePublicDir(): string {
  const publicDir = mkdtempSync(join(tmpdir(), 'bp426-public-'));
  writeFileSync(join(publicDir, 'index.html'), '<!doctype html><html><body>spa-root</body></html>');
  return publicDir;
}

describe('app skeleton', () => {
  let app: Awaited<ReturnType<typeof createApp>>;

  beforeAll(() => {
    app = createApp({ publicDir: makePublicDir(), logger: false });
  });

  afterAll(async () => {
    await app.close();
  });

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

describe('error handler 500 branch', () => {
  let app: Awaited<ReturnType<typeof createApp>>;

  beforeAll(() => {
    app = createApp({ publicDir: makePublicDir(), logger: false });
    app.get('/api/boom', async () => {
      throw new Error('kaboom: secret internal detail');
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('unexpected route errors answer a generic 500 problem without leaking details', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/boom' });

    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body.status).toBe(500);
    expect(body.type).toBe('/problems/internal-error');
    expect(body.title).toBe('Internal Server Error');
    expect(JSON.stringify(body)).not.toContain('kaboom');
  });
});

describe('loud guards', () => {
  it('createApp fails fast when the public directory does not exist', () => {
    expect(() => createApp({ publicDir: join(tmpdir(), 'bp426-no-such-dir') })).toThrow(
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
