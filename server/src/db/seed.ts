import { count } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { PgliteDatabase } from 'drizzle-orm/pglite';

import * as schema from './schema.js';
import { seedCategories } from './seed-data/categories.js';
import { seedProducts } from './seed-data/products.js';
import { seedPromos } from './seed-data/promos.js';

type Db = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

// Idempotent catalog seed: ON CONFLICT DO NOTHING on the slug/title unique
// keys, so re-running on every deploy or cold start never duplicates rows.
// Seed references are validated before insert: a typo in the data files
// fails loudly instead of inserting a NULL foreign key.
export async function runSeed(db: Db): Promise<void> {
  await db
    .insert(schema.categories)
    .values(seedCategories)
    .onConflictDoNothing({ target: schema.categories.slug });

  const categoryRows = await db
    .select({ id: schema.categories.id, slug: schema.categories.slug })
    .from(schema.categories);
  const categoryIdBySlug = new Map(categoryRows.map((row) => [row.slug, row.id]));

  const productRows = seedProducts.map((product) => {
    const categoryId = categoryIdBySlug.get(product.categorySlug);
    if (categoryId === undefined) {
      throw new Error(
        `Seed product "${product.slug}" references unknown category "${product.categorySlug}"`,
      );
    }
    return {
      slug: product.slug,
      name: product.name,
      description: product.description,
      price: product.price,
      categoryId,
      imageUrl: product.imageUrl,
      available: product.available,
      specs: product.specs,
    };
  });
  await db
    .insert(schema.products)
    .values(productRows)
    .onConflictDoNothing({ target: schema.products.slug });

  const storedProducts = await db
    .select({
      id: schema.products.id,
      slug: schema.products.slug,
      available: schema.products.available,
    })
    .from(schema.products);
  const storedBySlug = new Map(storedProducts.map((row) => [row.slug, row]));

  const promoRows = seedPromos.map((promo) => {
    const product = storedBySlug.get(promo.productSlug);
    if (product === undefined) {
      throw new Error(
        `Seed promo "${promo.title}" references unknown product "${promo.productSlug}"`,
      );
    }
    if (!product.available) {
      throw new Error(
        `Seed promo "${promo.title}" references unavailable product "${promo.productSlug}"`,
      );
    }
    return {
      title: promo.title,
      text: promo.text,
      productId: product.id,
    };
  });
  await db
    .insert(schema.promoBlocks)
    .values(promoRows)
    .onConflictDoNothing({ target: schema.promoBlocks.title });

  const [categoryCount] = await db.select({ value: count() }).from(schema.categories);
  const [productCount] = await db.select({ value: count() }).from(schema.products);
  const [promoCount] = await db.select({ value: count() }).from(schema.promoBlocks);
  console.log(
    `[db] seed: ${categoryCount.value} categories, ${productCount.value} products, ${promoCount.value} promos`,
  );
}
