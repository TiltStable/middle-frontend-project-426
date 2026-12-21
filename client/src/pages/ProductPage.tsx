import { Alert, Badge, Group, Image, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';

import { ApiError } from '../api/client';
import { fetchProduct } from '../api/catalog';

// Minimal product page: the promo blocks and the catalog cards link here.
// The course adds its own data-testid list with the product step; this page
// only proves the link target resolves to the same product data.
export default function ProductPage() {
  const { productId } = useParams();
  const productQuery = useQuery({
    queryKey: ['product', productId],
    // An unmatched id reaches the list-shaped /api/products/ route, which
    // answers 404 by design (parseProductId rejects the empty string).
    queryFn: ({ signal }) => fetchProduct(productId ?? '', signal),
  });

  if (productQuery.isPending) {
    return null;
  }

  if (productQuery.isError || productQuery.data === undefined) {
    // Only the contract's 404 means "not found": infrastructure failures
    // must not masquerade as a stale link.
    const isNotFound = productQuery.error instanceof ApiError && productQuery.error.status === 404;
    return (
      <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
        <Alert color="red" title={isNotFound ? 'Товар не найден' : 'Не удалось загрузить товар'}>
          {isNotFound
            ? 'Такого товара нет в каталоге — возможно, ссылка устарела.'
            : 'Проверьте соединение и попробуйте ещё раз.'}
        </Alert>
      </main>
    );
  }

  const product = productQuery.data;

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <Title order={1}>{product.name}</Title>
      <Group mt="md" gap="md">
        <Text fw={700}>{product.price.amount} ₽</Text>
        <Badge color={product.available ? 'green' : 'red'} variant="light">
          {product.available ? 'В наличии' : 'Нет в наличии'}
        </Badge>
      </Group>
      <Image
        src={product.imageUrl ?? '/images/placeholder.svg'}
        fallbackSrc="/images/placeholder.svg"
        h={320}
        fit="contain"
        mt="md"
        alt={product.name}
      />
      <Text mt="md">{product.description}</Text>
    </main>
  );
}
