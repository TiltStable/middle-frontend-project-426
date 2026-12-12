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
