import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../server/src/app.js';
import { runSeed } from '../server/src/db/seed.js';
import * as schema from '../server/src/db/schema.js';
import { makePublicDir, makeTestDb } from './helpers.js';

describe('catalog endpoints', () => {
  let app: Awaited<ReturnType<typeof createApp>>;
  let client: Awaited<ReturnType<typeof makeTestDb>>['client'];
  let db: Awaited<ReturnType<typeof makeTestDb>>['db'];

  beforeAll(async () => {
    const testDb = await makeTestDb();
    client = testDb.client;
    db = testDb.db;
    app = createApp({ db: testDb.db, publicDir: makePublicDir(), logger: false });
  }, 30000);

  afterAll(async () => {
    await app.close();
    await client.close();
  }, 30000);

  const list = (queryString = '') =>
    app.inject({ method: 'GET', url: `/api/products${queryString}` });

  describe('GET /api/categories', () => {
    it('answers every seeded category with the contract shape', async () => {
      const response = await app.inject({ method: 'GET', url: '/api/categories' });

      expect(response.statusCode).toBe(200);
      const categories = response.json();
      expect(categories).toHaveLength(9);
      for (const category of categories) {
        expect(Object.keys(category).sort()).toEqual(['id', 'name', 'slug']);
        expect(typeof category.id).toBe('string');
      }
    });

    it('answers in a stable order across requests', async () => {
      const first = await app.inject({ method: 'GET', url: '/api/categories' });
      const second = await app.inject({ method: 'GET', url: '/api/categories' });

      expect(first.json().map((c: { slug: string }) => c.slug)).toEqual(
        second.json().map((c: { slug: string }) => c.slug),
      );
    });
  });

  describe('GET /api/products (list)', () => {
    it('answers 200 with {items, meta} and the full product shape', async () => {
      const response = await list();

      expect(response.statusCode).toBe(200);
      const page = response.json();
      expect(page.items).toHaveLength(6);
      expect(page.meta).toEqual({ page: 1, perPage: 6, total: 51, totalPages: 9 });

      const product = page.items[0];
      expect(Object.keys(product).sort()).toEqual(
        [
          'available',
          'categoryId',
          'description',
          'id',
          'imageUrl',
          'name',
          'price',
          'slug',
        ].sort(),
      );
      expect(product.price).toEqual({ amount: expect.any(Number), currency: 'RUB' });
      expect(typeof product.id).toBe('string');
    });

    it('keeps unavailable products visible without the availability filter', async () => {
      const response = await list('?available=false');

      const page = response.json();
      expect(page.meta.total).toBe(2);
      for (const item of page.items) {
        expect(item.available).toBe(false);
      }
    });

    it('filters by category slug and treats an empty category as no filter', async () => {
      const filtered = await list('?category=videokarty');
      const page = filtered.json();
      expect(page.meta.total).toBe(8);
      for (const item of page.items) {
        expect(item.name).toMatch(/(NVIDIA|AMD|Intel|Gigabyte)/);
      }

      const empty = await list('?category=');
      expect(empty.json().meta.total).toBe(51);
    });

    it('filters by inclusive price bounds, one bound alone works', async () => {
      const both = await list('?priceMin=5000&priceMax=8000');
      for (const item of both.json().items) {
        expect(item.price.amount).toBeGreaterThanOrEqual(5000);
        expect(item.price.amount).toBeLessThanOrEqual(8000);
      }
      expect(both.json().meta.total).toBeGreaterThan(0);

      const onlyMin = await list('?priceMin=100000');
      for (const item of onlyMin.json().items) {
        expect(item.price.amount).toBeGreaterThanOrEqual(100000);
      }
    });

    it('matches the name substring case-insensitively', async () => {
      const response = await list('?q=ryzen');

      const page = response.json();
      expect(page.meta.total).toBeGreaterThan(0);
      for (const item of page.items) {
        expect(item.name.toLowerCase()).toContain('ryzen');
      }
    });

    it('keeps only available products when requested', async () => {
      const response = await list('?available=true');

      const page = response.json();
      expect(page.meta.total).toBe(49);
      for (const item of page.items) {
        expect(item.available).toBe(true);
      }
    });

    it('combines filters', async () => {
      const response = await list('?available=true&priceMax=8000');

      const page = response.json();
      expect(page.meta.total).toBeGreaterThan(0);
      for (const item of page.items) {
        expect(item.available).toBe(true);
        expect(item.price.amount).toBeLessThanOrEqual(8000);
      }
    });

    it('serves disjoint pages with stable order', async () => {
      const first = (await list('?page=1')).json();
      const second = (await list('?page=2')).json();
      const third = (await list('?page=3')).json();

      expect(second.meta).toEqual({ page: 2, perPage: 6, total: 51, totalPages: 9 });
      expect(second.items).toHaveLength(6);

      const seen = new Set<string>();
      for (const item of [...first.items, ...second.items, ...third.items]) {
        expect(seen.has(item.id)).toBe(false);
        seen.add(item.id);
      }
      expect(seen.size).toBe(18);
    });

    it('answers an empty page with the real total beyond the last page', async () => {
      const response = await list('?page=10');

      const page = response.json();
      expect(page.items).toEqual([]);
      expect(page.meta.total).toBe(51);
      expect(page.meta.page).toBe(10);
    });

    it('answers 200 with an empty list when priceMin exceeds priceMax', async () => {
      const response = await list('?priceMin=500000&priceMax=1000');

      expect(response.statusCode).toBe(200);
      expect(response.json().items).toEqual([]);
    });

    it('strips empty-string values before they become filters', async () => {
      const response = await list('?q=&priceMin=&category=&page=');

      expect(response.statusCode).toBe(200);
      expect(response.json().meta).toEqual({ page: 1, perPage: 6, total: 51, totalPages: 9 });
    });

    it.each([
      ['page below the range', 'page=0'],
      ['negative page', 'page=-1'],
      ['non-numeric page', 'page=abc'],
      ['page beyond int32', 'page=2147483648'],
      ['perPage below the range', 'perPage=0'],
      ['perPage above the range', 'perPage=49'],
      ['non-numeric perPage', 'perPage=abc'],
      ['non-numeric priceMin', 'priceMin=abc'],
      ['priceMin beyond int32', 'priceMin=2147483648'],
      ['non-boolean available', 'available=1'],
    ])('answers 400 validation-error for %s', async (_name, queryString) => {
      const response = await list(`?${queryString}`);

      expect(response.statusCode).toBe(400);
      expect(response.json().type).toBe('/problems/validation-error');
    });

    it('keeps a product without an image field-absent rather than null', async () => {
      // Both NV2 drives match the search; the 512 GB one has an image, the
      // 1 TB one was seeded without one.
      const response = await list('?q=nv2');

      const page = response.json();
      expect(page.items).toHaveLength(2);
      const withoutImage = page.items.filter(
        (item: { imageUrl?: string; name: string }) => !('imageUrl' in item),
      );
      expect(withoutImage).toHaveLength(1);
      expect(withoutImage[0]?.name).toBe('Kingston NV2 1 ТБ');
    });
  });

  describe('GET /api/promos', () => {
    it('answers the seeded blocks with the product inside, all available', async () => {
      const response = await app.inject({ method: 'GET', url: '/api/promos' });

      expect(response.statusCode).toBe(200);
      const promos = response.json();
      expect(promos).toHaveLength(3);
      for (const promo of promos) {
        expect(typeof promo.id).toBe('string');
        expect(typeof promo.title).toBe('string');
        expect(typeof promo.text).toBe('string');
        expect(promo.product.available).toBe(true);
        expect(promo.product.price.currency).toBe('RUB');
      }
      const productIds = promos.map((promo: { product: { id: string } }) => promo.product.id);
      expect(new Set(productIds).size).toBe(productIds.length);
    });

    it('keeps a promo on an unavailable product out of the response', async () => {
      const [unavailable] = await db
        .select({ id: schema.products.id })
        .from(schema.products)
        .where(eq(schema.products.available, false))
        .limit(1);
      expect(unavailable).toBeDefined();

      await db
        .insert(schema.promoBlocks)
        .values({ title: 'probe-block', text: 'probe', productId: unavailable?.id ?? 0 });

      try {
        const withProbe = await app.inject({ method: 'GET', url: '/api/promos' });
        const titles = withProbe.json().map((promo: { title: string }) => promo.title);
        expect(titles).not.toContain('probe-block');
      } finally {
        await db.delete(schema.promoBlocks).where(eq(schema.promoBlocks.title, 'probe-block'));
      }
    });

    it('answers an empty list when the shop advertises nothing', async () => {
      await db.delete(schema.promoBlocks);
      try {
        const response = await app.inject({ method: 'GET', url: '/api/promos' });
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual([]);
      } finally {
        await runSeed(db);
      }
      const restored = await app.inject({ method: 'GET', url: '/api/promos' });
      expect(restored.json()).toHaveLength(3);
    });
  });

  describe('GET /api/products/{productId} (card)', () => {
    it('answers 200 with the full product shape', async () => {
      const listResponse = await list();
      const known = listResponse.json().items[0];

      const response = await app.inject({
        method: 'GET',
        url: `/api/products/${known.id}`,
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().id).toBe(known.id);
      expect(response.json().price.currency).toBe('RUB');
    });

    it('answers 404 with the problem body for an unknown id', async () => {
      const response = await app.inject({ method: 'GET', url: '/api/products/999999' });

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({
        status: 404,
        type: '/problems/not-found',
        title: 'Resource not found',
      });
    });

    it.each([
      ['non-numeric id', 'abc'],
      ['id beyond int32', '2147483648'],
    ])('answers 404, not 500, for %s', async (_name, raw) => {
      const response = await app.inject({ method: 'GET', url: `/api/products/${raw}` });

      expect(response.statusCode).toBe(404);
      expect(response.json().type).toBe('/problems/not-found');
    });
  });
});
