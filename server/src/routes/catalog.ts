import { and, asc, count, eq, gte, ilike, lte } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import type { AppDb } from '../db/types.js';
import * as schema from '../db/schema.js';
import { notFoundProblem } from '../problems.js';
import type { components, paths } from '../../../shared/api-types.js';

type Category = components['schemas']['Category'];
type Product = components['schemas']['Product'];
type Promo = components['schemas']['Promo'];
// The query model is emitted as reusable parameters, not a schema: its
// client-side shape lives under the operation.
type ProductsQuery = NonNullable<NonNullable<paths['/api/products']['get']>['parameters']['query']>;

const PRODUCT_COLUMNS = {
  id: schema.products.id,
  slug: schema.products.slug,
  name: schema.products.name,
  description: schema.products.description,
  price: schema.products.price,
  categoryId: schema.products.categoryId,
  imageUrl: schema.products.imageUrl,
  available: schema.products.available,
};

const CURRENCY = 'RUB';
const INT32_MAX = 2147483647;

// Row ids are serial integers; the contract exposes strings, and coercion
// happens here — in the single place that builds a product response.
const toProduct = (row: {
  id: number;
  slug: string;
  name: string;
  description: string;
  price: number;
  categoryId: number;
  imageUrl: string | null;
  available: boolean;
}): Product => ({
  id: String(row.id),
  slug: row.slug,
  name: row.name,
  description: row.description,
  price: { amount: row.price, currency: CURRENCY },
  categoryId: String(row.categoryId),
  // Field-absent when there is no image: an empty string would render a
  // broken <img> on the frontend.
  ...(row.imageUrl !== null && row.imageUrl !== '' ? { imageUrl: row.imageUrl } : {}),
  available: row.available,
});

// An empty value means "no filter" (the frontend never sends empty fields
// itself, but shared links can carry them).
const stripEmptyQueryValues = async (request: FastifyRequest): Promise<void> => {
  const query = request.query as Record<string, unknown> | undefined;
  if (query && typeof query === 'object') {
    for (const key of Object.keys(query)) {
      if (query[key] === '') {
        delete query[key];
      }
    }
  }
};

// A non-numeric or int32-overflowing id answers 404 before the query:
// PostgreSQL would raise a 500 on both.
const parseProductId = (raw: string): number | null => {
  if (!/^\d+$/.test(raw)) {
    return null;
  }
  const id = Number.parseInt(raw, 10);
  return id >= 1 && id <= INT32_MAX ? id : null;
};

export function registerCatalogRoutes(app: FastifyInstance, db: AppDb): void {
  app.get('/api/categories', async () => {
    const rows = await db
      .select({
        id: schema.categories.id,
        slug: schema.categories.slug,
        name: schema.categories.name,
      })
      .from(schema.categories)
      .orderBy(asc(schema.categories.id));
    const categories: Category[] = rows.map((row) => ({ ...row, id: String(row.id) }));
    return categories;
  });

  app.get(
    '/api/products',
    { preValidation: stripEmptyQueryValues, schema: { querystring: { $ref: 'ProductsFilter#' } } },
    async (request) => {
      const query = request.query as ProductsQuery;
      const page = query.page ?? 1;
      const perPage = query.perPage ?? 6;

      // Filters combine: every present parameter narrows the same query.
      const conditions = [];
      if (query.category !== undefined) {
        conditions.push(eq(schema.categories.slug, query.category));
      }
      if (query.q !== undefined) {
        // Substring search by name; % and _ inside q match wider than a
        // literal — accepted as-is, as in the store backend project.
        conditions.push(ilike(schema.products.name, `%${query.q}%`));
      }
      if (query.priceMin !== undefined) {
        conditions.push(gte(schema.products.price, query.priceMin));
      }
      if (query.priceMax !== undefined) {
        conditions.push(lte(schema.products.price, query.priceMax));
      }
      if (query.available !== undefined) {
        conditions.push(eq(schema.products.available, query.available));
      }
      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [counted] = await db
        .select({ total: count() })
        .from(schema.products)
        .innerJoin(schema.categories, eq(schema.products.categoryId, schema.categories.id))
        .where(whereClause);
      const total = counted?.total ?? 0;

      const rows = await db
        .select(PRODUCT_COLUMNS)
        .from(schema.products)
        .innerJoin(schema.categories, eq(schema.products.categoryId, schema.categories.id))
        .where(whereClause)
        .orderBy(asc(schema.products.id))
        .limit(perPage)
        .offset((page - 1) * perPage);

      return {
        items: rows.map(toProduct),
        meta: { page, perPage, total, totalPages: Math.ceil(total / perPage) },
      };
    },
  );

  app.get('/api/products/:productId', async (request, reply) => {
    const productId = parseProductId((request.params as { productId: string }).productId);
    if (productId === null) {
      throw notFoundProblem();
    }

    const [row] = await db
      .select(PRODUCT_COLUMNS)
      .from(schema.products)
      .where(eq(schema.products.id, productId))
      .limit(1);
    if (row === undefined) {
      throw notFoundProblem();
    }

    void reply.code(200).send(toProduct(row));
  });

  // Promo blocks are stored content; the product rides inside so the home
  // page needs one request. Only available products are advertised: an
  // unavailable highlight reads as a shop error even when the seed guards it.
  app.get('/api/promos', async () => {
    const rows = await db
      .select({
        promoId: schema.promoBlocks.id,
        title: schema.promoBlocks.title,
        text: schema.promoBlocks.text,
        ...PRODUCT_COLUMNS,
      })
      .from(schema.promoBlocks)
      .innerJoin(schema.products, eq(schema.promoBlocks.productId, schema.products.id))
      .where(eq(schema.products.available, true))
      .orderBy(asc(schema.promoBlocks.id));

    const promos: Promo[] = rows.map((row) => ({
      id: String(row.promoId),
      title: row.title,
      text: row.text,
      product: toProduct(row),
    }));
    return promos;
  });
}
