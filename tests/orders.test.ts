import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createApp } from '../server/src/app.js';
import * as schema from '../server/src/db/schema.js';
import { makePublicDir, makeTestDb } from './helpers.js';

// Registration and login go through the real API endpoints: the tests pin
// the same session-cookie contract the browser uses.
describe('orders', () => {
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

  const sidFrom = (response: { headers: Record<string, unknown> }): string => {
    const raw = response.headers['set-cookie'];
    const cookie = (Array.isArray(raw) ? raw : [raw]).join(';');
    const match = /sid=([^;]+)/.exec(cookie);
    if (match === null) {
      throw new Error(`no sid cookie in the response: ${cookie}`);
    }
    return match[1] ?? '';
  };

  const registerUser = async (email: string, password = 'secret1'): Promise<string> => {
    const signup = await app.inject({
      method: 'POST',
      url: '/api/users',
      payload: { email, password },
    });
    expect(signup.statusCode).toBe(201);
    return sidFrom(signup);
  };

  const login = async (email: string, password: string): Promise<string> => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/session',
      payload: { email, password },
    });
    expect(response.statusCode).toBe(200);
    return sidFrom(response);
  };

  const placeOrder = (cookie: string, payload: Record<string, unknown>) =>
    app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { cookie: `sid=${cookie}` },
      payload,
    });

  const productIdBySlug = async (slug: string): Promise<string> => {
    const [row] = await db
      .select({ id: schema.products.id })
      .from(schema.products)
      .where(eq(schema.products.slug, slug));
    if (row === undefined) {
      throw new Error(`seed product not found: ${slug}`);
    }
    return String(row.id);
  };

  const productPrice = async (productId: string): Promise<number> => {
    const [row] = await db
      .select({ price: schema.products.price })
      .from(schema.products)
      .where(eq(schema.products.id, Number(productId)));
    return row?.price ?? 0;
  };

  it('answers 401 unauthorized to an anonymous visitor', async () => {
    const response = await placeOrder('', {
      items: [{ productId: '1', quantity: 1 }],
      shipping: { method: 'pickup', recipientName: 'A', phone: '1' },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json().type).toBe('/problems/unauthorized');
  });

  it('answers 401 to an anonymous request whose body shape is also broken', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/orders',
      payload: { items: 'broken' },
    });

    // The auth check runs before schema validation: the shape must not leak
    // a 400 that reads like "you almost made it".
    expect(response.statusCode).toBe(401);
  });

  it('answers 401 on GET /api/orders without a session', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/orders' });

    expect(response.statusCode).toBe(401);
  });

  it('creates a delivery order with the server-computed total and snapshots', async () => {
    const cookie = await registerUser('buyer1@example.com');
    const gpuId = await productIdBySlug('nvidia-geforce-rtx-4070-super');
    const cpuId = await productIdBySlug('amd-ryzen-9-7950x');
    const gpuPrice = await productPrice(gpuId);
    const cpuPrice = await productPrice(cpuId);

    const response = await placeOrder(cookie, {
      items: [
        { productId: gpuId, quantity: 1 },
        { productId: cpuId, quantity: 2 },
      ],
      shipping: {
        method: 'delivery',
        recipientName: 'Иван',
        phone: '+7 900 000-00-00',
        address: 'ул. Ленина, 1',
      },
      // the server must ignore client-sent money fields entirely
      total: 1,
      price: 1,
    });

    expect(response.statusCode).toBe(201);
    const order = response.json();
    expect(order.status).toBe('paid');
    expect(typeof order.id).toBe('string');
    // Prices come from the database products table, not from the payload.
    expect(order.total).toEqual({
      amount: gpuPrice + cpuPrice * 2,
      currency: 'RUB',
    });
    expect(order.items[0].productName).toBe('NVIDIA GeForce RTX 4070 Super');
    expect(order.items[0].priceAtPurchase).toEqual({ amount: gpuPrice, currency: 'RUB' });
    expect(order.items[1].quantity).toBe(2);
    expect(order.shipping).toEqual({
      method: 'delivery',
      recipientName: 'Иван',
      phone: '+7 900 000-00-00',
      address: 'ул. Ленина, 1',
    });
    expect(typeof order.createdAt).toBe('string');
    expect(Number.isNaN(Date.parse(order.createdAt))).toBe(false);

    // Snapshots are written to the database as copies.
    const stored = await client.query<{ product_name: string; unit_price: number }>(
      'SELECT product_name, unit_price FROM order_items ORDER BY id',
    );
    expect(stored.rows.map((row: { product_name: string }) => row.product_name)).toContain(
      'NVIDIA GeForce RTX 4070 Super',
    );
    expect(stored.rows.every((row: { unit_price: number }) => row.unit_price > 0)).toBe(true);
  });

  it('creates a pickup order and omits the address field entirely', async () => {
    const cookie = await registerUser('buyer2@example.com');
    const response = await placeOrder(cookie, {
      items: [{ productId: '2', quantity: 1 }],
      shipping: { method: 'pickup', recipientName: 'Пётр', phone: '222' },
    });

    expect(response.statusCode).toBe(201);
    expect('address' in response.json().shipping).toBe(false);
  });

  it('requires a non-empty address for delivery after the form check', async () => {
    const cookie = await registerUser('buyer3@example.com');

    const missing = await placeOrder(cookie, {
      items: [{ productId: '1', quantity: 1 }],
      shipping: { method: 'delivery', recipientName: 'Иван', phone: '111' },
    });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().type).toBe('/problems/address-required');

    const whitespace = await placeOrder(cookie, {
      items: [{ productId: '1', quantity: 1 }],
      shipping: { method: 'delivery', recipientName: 'Иван', phone: '111', address: '    ' },
    });
    expect(whitespace.statusCode).toBe(400);
    expect(whitespace.json().type).toBe('/problems/address-required');
  });

  it.each([
    [
      'empty items array',
      { items: [], shipping: { method: 'pickup', recipientName: 'A', phone: '1' } },
    ],
    [
      'zero quantity',
      {
        items: [{ productId: '1', quantity: 0 }],
        shipping: { method: 'pickup', recipientName: 'A', phone: '1' },
      },
    ],
    [
      'quantity above 99',
      {
        items: [{ productId: '1', quantity: 100 }],
        shipping: { method: 'pickup', recipientName: 'A', phone: '1' },
      },
    ],
    [
      'fractional quantity',
      {
        items: [{ productId: '1', quantity: 1.5 }],
        shipping: { method: 'pickup', recipientName: 'A', phone: '1' },
      },
    ],
    ['missing shipping', { items: [{ productId: '1', quantity: 1 }] }],
  ])('answers 400 validation-error for %s', async (_name, payload) => {
    // Each case registers its own user: it.each runs sequentially in the
    // same database, so a shared email would collide on the second case.
    const email = `validation-${_name.replace(/[^a-zA-Z0-9]/g, '')}@example.com`;
    await registerUser(email, 'secret1');
    const cookie = await login(email, 'secret1');
    const response = await placeOrder(cookie, payload);

    expect(response.statusCode).toBe(400);
    expect(response.json().type).toBe('/problems/validation-error');
  });

  it('sums duplicate products into one position and rejects a summed quantity above 99', async () => {
    const cookie = await registerUser('buyer4@example.com');
    const gpuId = await productIdBySlug('nvidia-geforce-rtx-4070-super');

    const response = await placeOrder(cookie, {
      items: [
        { productId: gpuId, quantity: 60 },
        { productId: gpuId, quantity: 60 },
      ],
      shipping: { method: 'pickup', recipientName: 'Дубль', phone: '1' },
    });

    // 60 + 60 = 120 is outside 1..99: rejected as a validation problem,
    // not as a 500 from the database CHECK.
    expect(response.statusCode).toBe(400);
    expect(response.json().type).toBe('/problems/validation-error');
  });

  it('collects ALL problematic ids and creates nothing', async () => {
    const cookie = await registerUser('buyer5@example.com');
    const gpuId = await productIdBySlug('nvidia-geforce-rtx-4070-super');
    const unavailableId = await productIdBySlug('nvidia-geforce-rtx-4090');

    const ordersBefore = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM orders');

    const response = await placeOrder(cookie, {
      items: [
        { productId: gpuId, quantity: 1 },
        { productId: unavailableId, quantity: 1 },
        { productId: '999999', quantity: 1 },
        { productId: 'abc', quantity: 1 },
      ],
      shipping: { method: 'pickup', recipientName: 'A', phone: '1' },
    });

    expect(response.statusCode).toBe(400);
    const problem = response.json();
    expect(problem.type).toBe('/problems/unavailable-items');
    // The available gpu is NOT in the list; missing and non-numeric are.
    expect(problem.unavailableProductIds).toEqual([unavailableId, '999999', 'abc']);

    const ordersAfter = await client.query('SELECT count(*)::int AS n FROM orders');
    expect((ordersAfter.rows[0] as { n: number } | undefined)?.n).toBe(
      (ordersBefore.rows[0] as { n: number } | undefined)?.n,
    );
  });

  it('lists only the current user orders, newest first', async () => {
    const cookieA = await registerUser('lista@example.com');
    const cookieB = await registerUser('listb@example.com');

    const slugA1 = 'nvidia-geforce-rtx-4070-super';
    const slugA2 = 'amd-ryzen-9-7950x';
    await placeOrder(cookieA, {
      items: [{ productId: await productIdBySlug(slugA1), quantity: 1 }],
      shipping: { method: 'pickup', recipientName: 'A1', phone: '1' },
    });
    await placeOrder(cookieA, {
      items: [{ productId: await productIdBySlug(slugA2), quantity: 2 }],
      shipping: { method: 'pickup', recipientName: 'A2', phone: '1' },
    });
    await placeOrder(cookieB, {
      items: [{ productId: '3', quantity: 1 }],
      shipping: { method: 'pickup', recipientName: 'B1', phone: '1' },
    });

    const listA = await app.inject({
      method: 'GET',
      url: '/api/orders',
      headers: { cookie: `sid=${cookieA}` },
    });
    const ordersA = listA.json();
    expect(ordersA).toHaveLength(2);
    // newest first: the second order comes first
    expect(ordersA[0].shipping.recipientName).toBe('A2');
    expect(ordersA[1].shipping.recipientName).toBe('A1');

    const listB = await app.inject({
      method: 'GET',
      url: '/api/orders',
      headers: { cookie: `sid=${cookieB}` },
    });
    const ordersB = listB.json();
    expect(ordersB).toHaveLength(1);
    expect(ordersB[0].shipping.recipientName).toBe('B1');
  });

  it('serves an own order and answers 404 for a foreign, missing, or non-numeric id', async () => {
    const cookieA = await registerUser('own@example.com');
    const created = await placeOrder(cookieA, {
      items: [{ productId: await productIdBySlug('nvidia-geforce-rtx-4070-super'), quantity: 1 }],
      shipping: { method: 'pickup', recipientName: 'Own', phone: '1' },
    });
    const ownId = created.json().id;

    const own = await app.inject({
      method: 'GET',
      url: `/api/orders/${ownId}`,
      headers: { cookie: `sid=${cookieA}` },
    });
    expect(own.statusCode).toBe(200);
    expect(own.json().id).toBe(ownId);

    const cookieB = await registerUser('foreign@example.com');
    const foreign = await app.inject({
      method: 'GET',
      url: `/api/orders/${ownId}`,
      headers: { cookie: `sid=${cookieB}` },
    });
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json().type).toBe('/problems/not-found');

    const missing = await app.inject({
      method: 'GET',
      url: '/api/orders/999999',
      headers: { cookie: `sid=${cookieA}` },
    });
    expect(missing.statusCode).toBe(404);

    const notNumeric = await app.inject({
      method: 'GET',
      url: '/api/orders/abc',
      headers: { cookie: `sid=${cookieA}` },
    });
    expect(notNumeric.statusCode).toBe(404);
  });

  it('keeps purchase-time prices when the catalog changes', async () => {
    const cookie = await registerUser('snapshot@example.com');
    const gpuId = await productIdBySlug('nvidia-geforce-rtx-4070-super');
    const priceBefore = await productPrice(gpuId);

    const created = await placeOrder(cookie, {
      items: [{ productId: gpuId, quantity: 1 }],
      shipping: { method: 'pickup', recipientName: 'Snap', phone: '1' },
    });
    expect(created.statusCode).toBe(201);

    await db
      .update(schema.products)
      .set({ price: priceBefore * 2 })
      .where(eq(schema.products.slug, 'nvidia-geforce-rtx-4070-super'));

    const after = await app.inject({
      method: 'GET',
      url: `/api/orders/${created.json().id}`,
      headers: { cookie: `sid=${cookie}` },
    });
    expect(after.json().items[0].priceAtPurchase.amount).toBe(priceBefore);
    expect(after.json().total.amount).toBe(priceBefore);
  });
});
