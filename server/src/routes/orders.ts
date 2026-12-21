import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { AppDb } from '../db/types.js';
import * as schema from '../db/schema.js';
import { COOKIE_NAME } from './auth.js';
import { findActiveSession } from '../auth/sessions.js';
import {
  addressRequiredProblem,
  notFoundProblem,
  unauthorizedProblem,
  unavailableItemsProblem,
  validationProblem,
} from '../problems.js';
import type { components } from '../../../shared/api-types.js';

type Order = components['schemas']['Order'];
type OrderItem = components['schemas']['OrderItem'];
type Shipping = components['schemas']['ShippingDetails'];

const CURRENCY = 'RUB';
const INT32_MAX = 2147483647;

// The cart may carry duplicates for one product (added twice): quantities
// sum up, keyed by the canonical numeric id so '1' and '01' do not slip
// past the merge. Non-numeric raw ids are kept verbatim — they end up in
// the unavailable-items list as the client sent them.
interface MergedPosition {
  rawId: string;
  numericId: number | null;
  quantity: number;
}

const mergeItems = (items: { productId: string; quantity: number }[]): MergedPosition[] => {
  const merged = new Map<string, MergedPosition>();
  for (const item of items) {
    const numericId = /^\d+$/.test(item.productId) ? Number(item.productId) : null;
    const key = numericId !== null ? String(numericId) : item.productId;
    const previous = merged.get(key);
    if (previous) {
      previous.quantity += item.quantity;
    } else {
      merged.set(key, { rawId: item.productId, numericId, quantity: item.quantity });
    }
  }
  return [...merged.values()];
};

const toOrderItem = (row: {
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
}): OrderItem => ({
  productId: String(row.productId),
  productName: row.productName,
  priceAtPurchase: { amount: row.unitPrice, currency: CURRENCY },
  quantity: row.quantity,
});

const toShipping = (row: {
  shippingMethod: string;
  recipientName: string;
  recipientPhone: string;
  address: string | null;
}): Shipping => ({
  method: row.shippingMethod,
  recipientName: row.recipientName,
  phone: row.recipientPhone,
  // whitespace-only address is the same as none: the POST reply and the
  // cabinet view must not disagree about it
  ...(row.address !== null && row.address !== '' ? { address: row.address } : {}),
});

const toOrder = (
  row: {
    id: number;
    status: string;
    shippingMethod: string;
    recipientName: string;
    recipientPhone: string;
    address: string | null;
    total: number;
    createdAt: Date;
  },
  items: OrderItem[],
): Order => ({
  id: String(row.id),
  status: 'paid',
  items,
  shipping: toShipping(row),
  total: { amount: row.total, currency: CURRENCY },
  createdAt: row.createdAt.toISOString(),
});

export function registerOrdersRoutes(app: FastifyInstance, db: AppDb, sessionTtlMs: number): void {
  // The session cookie resolves to the buyer before anything else runs: the
  // endpoint is authorized-only, so an anonymous request answers 401 even
  // when the body is also broken (preValidation precedes schema validation).
  const resolveUserId = async (request: FastifyRequest): Promise<number> => {
    const token = request.cookies[COOKIE_NAME];
    if (token !== undefined && token !== '') {
      const userId = await findActiveSession(db, token, sessionTtlMs);
      if (userId !== null) {
        return userId;
      }
    }
    throw unauthorizedProblem();
  };

  app.post(
    '/api/orders',
    {
      schema: { body: { $ref: 'CreateOrderRequest#' } },
      preValidation: async (request) => {
        await resolveUserId(request);
      },
    },
    async (request, reply) => {
      const userId = await resolveUserId(request);
      const body = request.body as components['schemas']['CreateOrderRequest'];

      if (body.shipping.method === 'delivery' && !(body.shipping.address ?? '').trim()) {
        throw addressRequiredProblem();
      }

      // The shape only validates each line separately: a product added
      // twice must not sneak a summed quantity past the database CHECK.
      const merged = mergeItems(body.items);
      for (const position of merged) {
        if (position.quantity < 1 || position.quantity > 99) {
          throw validationProblem(
            `Quantity for product ${position.rawId} must be between 1 and 99`,
          );
        }
      }

      const numericIds = merged
        .map((position) => position.numericId)
        .filter((id): id is number => id !== null);
      const found =
        numericIds.length > 0
          ? await db
              .select({
                id: schema.products.id,
                name: schema.products.name,
                price: schema.products.price,
                available: schema.products.available,
              })
              .from(schema.products)
              .where(inArray(schema.products.id, numericIds))
          : [];
      const productById = new Map(found.map((row) => [row.id, row]));

      // Missing (unknown id) and unavailable products collect together;
      // the raw ids answer in the merge order.
      const unavailable: string[] = [];
      const positions: { id: number; name: string; price: number; quantity: number }[] = [];
      for (const position of merged) {
        const product =
          position.numericId !== null ? productById.get(position.numericId) : undefined;
        if (product === undefined || !product.available) {
          unavailable.push(position.rawId);
          continue;
        }
        positions.push({
          id: product.id,
          name: product.name,
          price: product.price,
          quantity: position.quantity,
        });
      }
      if (unavailable.length > 0) {
        throw unavailableItemsProblem(unavailable);
      }

      // total is a database fact: prices come from the SELECT above, the
      // client's money fields were never read.
      const total = positions.reduce(
        (sum, position) => sum + position.price * position.quantity,
        0,
      );

      // Both inserts commit or roll back together: a half-written order is
      // never visible.
      const created = await db.transaction(async (tx) => {
        // No-arg returning(): the two-argument overload does not resolve on
        // the union of the two drizzle drivers the app is typed against.
        const inserted = await tx
          .insert(schema.orders)
          .values({
            userId,
            shippingMethod: body.shipping.method,
            recipientName: body.shipping.recipientName,
            recipientPhone: body.shipping.phone,
            address: (body.shipping.address ?? '').trim() !== '' ? body.shipping.address : null,
            total,
          })
          .returning();
        const order = inserted[0];
        if (order === undefined) {
          throw new Error('insert into orders returned no rows');
        }
        await tx.insert(schema.orderItems).values(
          positions.map((position) => ({
            orderId: order.id,
            productId: position.id,
            productName: position.name,
            unitPrice: position.price,
            quantity: position.quantity,
          })),
        );
        return order;
      });

      void reply.code(201).send({
        id: String(created.id),
        status: 'paid' as const,
        items: positions.map((position) => ({
          productId: String(position.id),
          productName: position.name,
          priceAtPurchase: { amount: position.price, currency: CURRENCY },
          quantity: position.quantity,
        })),
        shipping: {
          method: body.shipping.method,
          recipientName: body.shipping.recipientName,
          phone: body.shipping.phone,
          ...(body.shipping.address !== undefined && body.shipping.address.trim() !== ''
            ? { address: body.shipping.address }
            : {}),
        },
        total: { amount: total, currency: CURRENCY },
        createdAt: created.createdAt.toISOString(),
      });
    },
  );

  // Isolation lives in the query itself: a foreign order is unreachable,
  // not filtered after the fact.
  app.get('/api/orders', { preValidation: resolveUserId }, async (request) => {
    const userId = await resolveUserId(request);
    const orderRows = await db
      .select()
      .from(schema.orders)
      .where(eq(schema.orders.userId, userId))
      .orderBy(desc(schema.orders.createdAt), desc(schema.orders.id));

    const orderIds = orderRows.map((row) => row.id);
    const itemRows =
      orderIds.length > 0
        ? await db
            .select()
            .from(schema.orderItems)
            .where(inArray(schema.orderItems.orderId, orderIds))
            .orderBy(asc(schema.orderItems.id))
        : [];

    const orders: Order[] = orderRows.map((row) => ({
      id: String(row.id),
      status: 'paid' as const,
      items: itemRows.filter((item) => item.orderId === row.id).map(toOrderItem),
      shipping: toShipping(row),
      total: { amount: row.total, currency: CURRENCY },
      createdAt: row.createdAt.toISOString(),
    }));
    return orders;
  });

  app.get('/api/orders/:orderId', { preValidation: resolveUserId }, async (request, reply) => {
    const raw = (request.params as { orderId: string }).orderId;
    if (!/^\d+$/.test(raw) || Number(raw) > INT32_MAX || Number(raw) < 1) {
      throw notFoundProblem();
    }

    const userId = await resolveUserId(request);
    const [orderRow] = await db
      .select()
      .from(schema.orders)
      .where(and(eq(schema.orders.id, Number(raw)), eq(schema.orders.userId, userId)))
      .limit(1);
    if (orderRow === undefined) {
      throw notFoundProblem();
    }

    const itemRows = await db
      .select()
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, orderRow.id))
      .orderBy(asc(schema.orderItems.id));

    void reply.code(200).send(toOrder(orderRow, itemRows.map(toOrderItem)));
  });
}
