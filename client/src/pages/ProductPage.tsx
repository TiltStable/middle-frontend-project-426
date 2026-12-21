import { useState } from 'react';
import { Alert, Badge, Button, Group, Image, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';

import { ApiError } from '../api/client';
import { fetchProduct } from '../api/catalog';
import { useCartMutations } from '../lib/cart';

// Minimal product page: the promo blocks and the catalog cards link here.
// The course adds its own data-testid list with the product step; this page
// only proves the link target resolves to the same product data.
export default function ProductPage() {
  const { productId } = useParams();
  const { add } = useCartMutations();
  const [storageError, setStorageError] = useState(false);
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
      <Title order={1} data-testid="product-name">
        {product.name}
      </Title>
      <Group mt="md" gap="md">
        <Text fw={700} data-testid="product-price">
          {product.price.amount} ₽
        </Text>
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
      <Text mt="md" data-testid="product-description">
        {product.description}
      </Text>
      {/* Advertising an unavailable product reads as a shop error: the add
          button stays visible but disabled for them. A failed localStorage
          write (disabled storage, quota) must not look like a dead click. */}
      {storageError && (
        <Alert color="red" title="Не удалось сохранить корзину" mt="md">
          Проверьте настройки браузера (доступ к хранилищу) и попробуйте ещё раз.
        </Alert>
      )}
      <Button
        mt="md"
        data-testid="product-add-to-cart"
        disabled={!product.available}
        onClick={() => {
          if (!add(product.id)) {
            setStorageError(true);
          }
        }}
      >
        Добавить в корзину
      </Button>
    </main>
  );
}
