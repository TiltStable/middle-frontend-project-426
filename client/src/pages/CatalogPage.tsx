import { Alert, Button, SimpleGrid, Text, Title } from '@mantine/core';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';

import { fetchCategories, fetchProducts } from '../api/catalog';
import CatalogFilters from '../components/CatalogFilters';
import CatalogPagination from '../components/CatalogPagination';
import ProductCard from '../components/ProductCard';

// The URL is the source of truth for the catalog state: reloads, sharing a
// link and the browser buttons all restore the same result set. The controls
// echo their draft state instantly; the request follows the URL.
export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const committed = {
    category: searchParams.get('category') ?? '',
    q: searchParams.get('q') ?? '',
    priceMin: searchParams.get('priceMin') ?? '',
    priceMax: searchParams.get('priceMax') ?? '',
    available: searchParams.get('available') === 'true',
  };
  const page = Number.parseInt(searchParams.get('page') ?? '1', 10);
  const safePage = Number.isInteger(page) && page >= 1 ? page : 1;

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: ({ signal }) => fetchCategories(signal),
  });

  const productsQuery = useQuery({
    queryKey: [
      'products',
      committed.category,
      committed.q,
      committed.priceMin,
      committed.priceMax,
      committed.available,
      safePage,
    ],
    queryFn: ({ signal }) =>
      fetchProducts(
        {
          category: committed.category,
          q: committed.q,
          priceMin: committed.priceMin,
          priceMax: committed.priceMax,
          available: committed.available,
          page: safePage,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
    retry: false,
  });

  // Filter changes rewrite the URL without the page number: a filter applies
  // to the whole result set, keeping the old page would show an empty screen
  // where the matching goods should be.
  const commitFilters = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') {
        next.delete(key);
      } else {
        next.set(key, value);
      }
    }
    next.delete('page');
    setSearchParams(next);
  };

  const changePage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete('page');
    } else {
      next.set('page', String(nextPage));
    }
    setSearchParams(next);
  };

  const products = productsQuery.data;

  return (
    <main style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      <Title order={1}>Каталог</Title>
      <div className="catalog-layout" style={{ display: 'grid', gap: 24, marginTop: 16 }}>
        <div>
          {categoriesQuery.isError && (
            <Alert color="red" title="Не удалось загрузить категории" mb="md">
              <Text size="sm">Список категорий недоступен.</Text>
              <Button
                size="xs"
                variant="outline"
                color="red"
                mt="sm"
                onClick={() => categoriesQuery.refetch()}
              >
                Повторить
              </Button>
            </Alert>
          )}
          <CatalogFilters
            committed={committed}
            categories={categoriesQuery.data ?? []}
            onCommit={commitFilters}
          />
        </div>
        <div style={{ minWidth: 0 }}>
          {productsQuery.isError && (
            <Alert color="red" title="Не удалось загрузить каталог">
              {productsQuery.error instanceof Error
                ? productsQuery.error.message
                : 'Попробуйте обновить страницу.'}
            </Alert>
          )}
          {products !== undefined && products.items.length === 0 && (
            <Alert color="yellow" title="Ничего не найдено" data-testid="catalog-empty">
              Под выбранные фильтры не подошёл ни один товар. Сбросьте часть фильтров или измените
              запрос.
            </Alert>
          )}
          {products !== undefined && products.items.length > 0 && (
            <div style={{ opacity: productsQuery.isFetching ? 0.6 : 1 }}>
              <SimpleGrid cols={{ base: 1, xs: 2, lg: 3 }} spacing="md" data-testid="catalog-list">
                {products.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </SimpleGrid>
              <CatalogPagination meta={products.meta} onPageChange={changePage} />
            </div>
          )}
          {/* A stale shared link can point beyond the last page: the response
              is legitimately empty, but the visitor needs a way back. */}
          {products !== undefined &&
            products.items.length === 0 &&
            products.meta.total > 0 &&
            products.meta.page > 1 && (
              <CatalogPagination meta={products.meta} onPageChange={changePage} />
            )}
        </div>
      </div>
    </main>
  );
}
