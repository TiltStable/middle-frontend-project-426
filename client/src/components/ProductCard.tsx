import { Badge, Card, Group, Image, Text } from '@mantine/core';

import type { components } from '../../../shared/api-types';

type Product = components['schemas']['Product'];

interface ProductCardProps {
  product: Product;
}

const PLACEHOLDER_IMAGE = '/images/placeholder.svg';

export default function ProductCard({ product }: ProductCardProps) {
  return (
    <Card
      shadow="sm"
      padding="md"
      radius="md"
      withBorder
      data-testid="catalog-item"
      data-available={String(product.available)}
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      <Card.Section>
        <Image
          src={product.imageUrl ?? PLACEHOLDER_IMAGE}
          fallbackSrc={PLACEHOLDER_IMAGE}
          h={180}
          alt={product.name}
        />
      </Card.Section>
      <Group justify="space-between" mt="sm">
        <AnchorHref product={product} />
        <Text fw={700} data-testid="catalog-item-price">
          {product.price.amount} ₽
        </Text>
      </Group>
      <Text size="sm" c="dimmed" mt="xs" lineClamp={2}>
        {product.description}
      </Text>
      <Group mt="auto" pt="sm">
        <Badge
          color={product.available ? 'green' : 'red'}
          variant="light"
          data-testid="catalog-item-availability"
          data-available={String(product.available)}
        >
          {product.available ? 'В наличии' : 'Нет в наличии'}
        </Badge>
      </Group>
    </Card>
  );
}

// The card name is the link to the product page (the page itself arrives
// with its own step; the SPA wildcard sends early clickers back home).
function AnchorHref({ product }: { product: Product }) {
  return (
    <Text
      component="a"
      href={`/products/${product.id}`}
      fw={600}
      style={{ color: 'inherit' }}
      data-testid="catalog-item-name"
    >
      {product.name}
    </Text>
  );
}
