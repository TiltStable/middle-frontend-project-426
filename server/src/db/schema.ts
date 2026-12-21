import { sql } from 'drizzle-orm';

import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Catalog schema. slugs are the idempotency keys of the seed; specs is a
// free-form key-value map because product attributes differ per category
// and the course filters (category/price/search/availability) never query
// inside it.
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
});

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    price: integer('price').notNull(),
    categoryId: integer('category_id')
      .notNull()
      .references(() => categories.id),
    imageUrl: text('image_url'),
    available: boolean('available').notNull().default(true),
    specs: jsonb('specs').$type<Record<string, string>>().notNull().default({}),
  },
  (table) => [
    check('products_price_positive', sql`${table.price} > 0`),
    index('products_category_id_idx').on(table.categoryId),
    index('products_price_idx').on(table.price),
  ],
);

// One product cannot appear in two promo blocks: the unique index is the
// lesson of the store backend project, fixed in the schema from day one.
export const promoBlocks = pgTable(
  'promo_blocks',
  {
    id: serial('id').primaryKey(),
    title: text('title').notNull().unique(),
    text: text('text').notNull(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id),
  },
  (table) => [uniqueIndex('promo_blocks_product_id_unique').on(table.productId)],
);

// The account is the buyer: orders will reference it from the checkout step.
// The password never leaves this table in plaintext, only as a scrypt string.
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Server-side sessions: the cookie carries an opaque random token, this row
// is the source of truth. The token cannot be guessed or forged, so the
// cookie needs no signature. created_at is the server-checked TTL (the
// cookie Max-Age only tells the browser when to forget it).
export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

// Immutable purchase history: paid at creation, no status changes, no
// cancellations (the course contract). The total is the server-computed
// fact; pickup orders keep address NULL.
export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id),
    status: text('status').notNull().default('paid'),
    shippingMethod: text('shipping_method').notNull(),
    recipientName: text('recipient_name').notNull(),
    recipientPhone: text('recipient_phone').notNull(),
    address: text('address'),
    total: integer('total').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('orders_status_paid', sql`${table.status} = 'paid'`),
    check('orders_total_positive', sql`${table.total} > 0`),
    index('orders_user_id_idx').on(table.userId),
  ],
);

// Snapshot rows: name and price are copied at purchase time, so an old
// order stays readable even if the product later disappears from the
// catalog — product_id deliberately has no foreign key.
export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: integer('product_id').notNull(),
    productName: text('product_name').notNull(),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    check('order_items_unit_price_positive', sql`${table.unitPrice} > 0`),
    check('order_items_quantity_range', sql`${table.quantity} BETWEEN 1 AND 99`),
    index('order_items_order_id_idx').on(table.orderId),
  ],
);
