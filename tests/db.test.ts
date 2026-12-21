import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { count, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import * as schema from '../server/src/db/schema.js';
import { runSeed } from '../server/src/db/seed.js';
import { seedProducts } from '../server/src/db/seed-data/products.js';

// PGlite is an in-process Postgres: the same committed SQL migrations run
// here that the production server applies at startup. hookTimeout gives the
// embedded instance time to boot (the lesson of the store backend project).
const migrationsFolder = resolve(process.cwd(), 'drizzle');

let client: PGlite;
let db: PgliteDatabase<typeof schema>;

beforeAll(async () => {
  client = new PGlite();
  db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
}, 30000);

afterAll(async () => {
  if (client) {
    await client.close();
  }
});

describe('catalog database', () => {
  it('seed is idempotent and fills the catalog to the required sizes', async () => {
    await runSeed(db);
    await runSeed(db);

    const [categoryCount] = await db.select({ value: count() }).from(schema.categories);
    const [productCount] = await db.select({ value: count() }).from(schema.products);
    const [promoCount] = await db.select({ value: count() }).from(schema.promoBlocks);

    expect(categoryCount.value).toBe(9);
    expect(productCount.value).toBe(51);
    expect(promoCount.value).toBe(3);
  });

  it('exactly two products are unavailable', async () => {
    await runSeed(db);

    const [unavailableCount] = await db
      .select({ value: count() })
      .from(schema.products)
      .where(eq(schema.products.available, false));

    expect(unavailableCount.value).toBe(2);
  });

  it('every category holds at least two products', async () => {
    await runSeed(db);

    const rows = await db
      .select({ categoryId: schema.products.categoryId, value: count() })
      .from(schema.products)
      .groupBy(schema.products.categoryId);

    expect(rows.length).toBe(9);
    for (const row of rows) {
      expect(row.value).toBeGreaterThanOrEqual(2);
    }
  });

  it('every referenced product image exists among the client assets', () => {
    for (const product of seedProducts) {
      if (product.imageUrl !== null) {
        const imagePath = resolve(
          process.cwd(),
          'client/public',
          product.imageUrl.replace(/^\//, ''),
        );
        expect(
          existsSync(imagePath),
          `missing asset for ${product.slug}: ${product.imageUrl}`,
        ).toBe(true);
      }
    }
  });
});
