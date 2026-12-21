import {
  Anchor,
  Alert,
  Button,
  Card,
  Group,
  Image,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';

import { fetchPromos } from '../api/promos';

// The home page is regular data-driven content: promo blocks live in the
// database, so retargeting the shop's highlight never means a rebuild.
// An empty promo list is a valid state — the page stays usable and the
// catalog remains one click away.
export default function HomePage() {
  const promosQuery = useQuery({
    queryKey: ['promos'],
    queryFn: ({ signal }) => fetchPromos(signal),
  });

  const promos = promosQuery.data ?? [];

  return (
    <main style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
      <Title order={1}>Магазин комплектующих для ПК</Title>
      <Text mt="md" maw={720}>
        Собираем рабочие и игровые конфигурации из проверенных комплектующих: от процессоров и
        видеокарт до блоков питания и корпусов. Цены — целые рубли, наличие — честное.
      </Text>
      <Button component={Link} to="/catalog" mt="md">
        Перейти в каталог
      </Button>

      {/* An empty promo list is a valid state, but a failed request must not
          look like one: the shop owner has to see the difference. */}
      {promosQuery.isError && (
        <Alert color="red" title="Не удалось загрузить предложения" mt="xl">
          {promosQuery.error instanceof Error
            ? promosQuery.error.message
            : 'Попробуйте обновить страницу.'}
          <Button
            size="xs"
            variant="outline"
            color="red"
            mt="sm"
            onClick={() => promosQuery.refetch()}
          >
            Повторить
          </Button>
        </Alert>
      )}

      {promos.length > 0 && (
        <>
          <Title order={2} mt="xl">
            Предложения месяца
          </Title>
          <SimpleGrid
            cols={{ base: 1, xs: 2, lg: 3 }}
            spacing="md"
            mt="md"
            data-testid="home-promo"
          >
            {promos.map((promo) => (
              <Card
                key={promo.id}
                component="a"
                href={`/products/${promo.product.id}`}
                shadow="sm"
                padding="lg"
                radius="md"
                withBorder
                data-testid="home-promo-item"
                style={{ display: 'flex', flexDirection: 'column' }}
              >
                <Title order={3}>{promo.title}</Title>
                <Text size="sm" c="dimmed" mt="xs">
                  {promo.text}
                </Text>
                <Group mt="auto" pt="md" justify="space-between" wrap="nowrap">
                  <Stack gap={0} style={{ minWidth: 0 }}>
                    <Text fw={600} truncate>
                      {promo.product.name}
                    </Text>
                    <Text fw={700}>{promo.product.price.amount} ₽</Text>
                  </Stack>
                  {promo.product.imageUrl !== undefined && (
                    <Image
                      src={promo.product.imageUrl}
                      h={72}
                      w={96}
                      fit="contain"
                      alt={promo.product.name}
                    />
                  )}
                </Group>
              </Card>
            ))}
          </SimpleGrid>
        </>
      )}
      <Text mt="xl">
        Ищете что-то конкретное?{' '}
        <Anchor component={Link} to="/catalog">
          Весь каталог — в одном месте.
        </Anchor>
      </Text>
    </main>
  );
}
