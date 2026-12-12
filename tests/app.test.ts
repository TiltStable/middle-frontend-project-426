import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/src/app';

describe('app skeleton', () => {
  let app: Awaited<ReturnType<typeof createApp>>;

  beforeAll(() => {
    const publicDir = mkdtempSync(join(tmpdir(), 'bp426-public-'));
    writeFileSync(
      join(publicDir, 'index.html'),
      '<!doctype html><html><body>spa-root</body></html>',
    );
    app = createApp({ publicDir, logger: false });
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
    expect(String(body.type).endsWith('not-found')).toBe(true);
    expect(typeof body.title).toBe('string');
  });

  it('GET /deep-link serves the SPA index.html', async () => {
    const res = await app.inject({ method: 'GET', url: '/deep-link' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('spa-root');
  });
});
