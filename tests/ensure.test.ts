import { beforeEach, describe, expect, it, vi } from 'vitest';

// MockClient records construction config and lets each test script the
// behavior of connect/query/end through module-level switches.
const clientInstances: MockClient[] = [];
let creatorQueryError: (Error & { code?: string }) | null = null;
let probeError: (Error & { code?: string }) | null = null;
let endCalls = 0;
let lastCreatorQuery: string | null = null;

class MockClient {
  connectionString: string;
  constructor(config: { connectionString: string; connectionTimeoutMillis?: number }) {
    this.connectionString = config.connectionString;
    clientInstances.push(this);
  }
  async connect(): Promise<void> {
    if (probeError) {
      throw probeError;
    }
    if (new URL(this.connectionString).pathname === '/postgres') {
      return;
    }
    throw Object.assign(new Error('database "x" does not exist'), { code: '3D000' });
  }
  async query(sql: string): Promise<void> {
    lastCreatorQuery = sql;
    if (creatorQueryError) {
      throw creatorQueryError;
    }
  }
  async end(): Promise<void> {
    endCalls += 1;
  }
}

vi.mock('pg', () => ({ default: { Client: MockClient } }));

const { ensureDatabase, fallbackUrlOf } = await import('../server/src/db/ensure.js');

beforeEach(() => {
  clientInstances.length = 0;
  creatorQueryError = null;
  probeError = null;
  endCalls = 0;
  lastCreatorQuery = null;
});

describe('ensureDatabase', () => {
  it('creates the missing database through the maintenance connection', async () => {
    await ensureDatabase('postgres://postgres:postgres@host:5432/pcparts426');

    expect(clientInstances).toHaveLength(2);
    const creator = clientInstances[1];
    expect(creator.connectionString).toBe('postgres://postgres:postgres@host:5432/postgres');
    expect(lastCreatorQuery).toBe('CREATE DATABASE "pcparts426"');
    expect(endCalls).toBe(1);
  });

  it('does not create anything when the probe connects successfully', async () => {
    const originalConnect = MockClient.prototype.connect;
    MockClient.prototype.connect = async function mockConnect(this: MockClient): Promise<void> {
      expect(new URL(this.connectionString).pathname).not.toBe('/postgres');
    };

    await ensureDatabase('postgres://postgres:postgres@host:5432/pcparts426');

    expect(clientInstances).toHaveLength(1);
    expect(endCalls).toBe(1);
    MockClient.prototype.connect = originalConnect;
  });

  it('rethrows probe failures without attempting creation', async () => {
    probeError = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });

    await expect(
      ensureDatabase('postgres://postgres:postgres@host:5432/pcparts426'),
    ).rejects.toThrow(/existence probe for "pcparts426" failed/);
    expect(clientInstances).toHaveLength(1);
  });

  it('treats 42P04 from the CREATE as success', async () => {
    creatorQueryError = Object.assign(new Error('duplicate'), { code: '42P04' });

    await expect(
      ensureDatabase('postgres://postgres:postgres@host:5432/pcparts426'),
    ).resolves.toBeUndefined();
    expect(endCalls).toBe(1);
  });

  it('rethrows non-duplicate CREATE failures with context', async () => {
    creatorQueryError = Object.assign(new Error('permission denied'), { code: '42501' });

    await expect(
      ensureDatabase('postgres://postgres:postgres@host:5432/pcparts426'),
    ).rejects.toThrow(/CREATE DATABASE "pcparts426" failed/);
    expect(endCalls).toBe(1);
  });

  it('rejects a DATABASE_URL without a database name', async () => {
    await expect(ensureDatabase('postgres://postgres:postgres@host:5432')).rejects.toThrow(
      /no database name in its path/,
    );
    expect(clientInstances).toHaveLength(0);
  });

  it('rejects database names outside the plain charset', async () => {
    await expect(
      ensureDatabase('postgres://postgres:postgres@host:5432/pc%22parts'),
    ).rejects.toThrow(/outside \[A-Za-z0-9_\$\]/);
    expect(clientInstances).toHaveLength(0);
  });
});

describe('fallbackUrlOf', () => {
  it('swaps the path to /postgres and keeps query strings and port', () => {
    expect(fallbackUrlOf('postgres://postgres:postgres@host:5432/pcparts426')).toBe(
      'postgres://postgres:postgres@host:5432/postgres',
    );
    expect(fallbackUrlOf('postgres://postgres:postgres@host/db?sslmode=require')).toBe(
      'postgres://postgres:postgres@host/postgres?sslmode=require',
    );
  });
});
