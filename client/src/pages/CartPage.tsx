import { Alert, Button, Group, NumberInput, Paper, Stack, Text, Title } from '@mantine/core';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router';

import { ApiError } from '../api/client';
import { fetchProduct } from '../api/catalog';
import { QTY_MIN, useCart, useCartMutations } from '../lib/cart';

// The cart itself holds only ids and quantities: names and prices are read
// fresh from the catalog on every visit (one query per entry), so a price
// change while a product sits in the cart is visible immediately. The total
// shown here is advisory — the backend recomputes it at checkout and does
// not trust this number.
export default function CartPage() {
  const { data: entries, isPending: cartPending } = useCart();
  const { setQuantity, remove } = useCartMutations();

  const cartEntries = entries ?? [];

  const productQueries = useQueries({
    queries: cartEntries.map((entry) => ({
      queryKey: ['product', String(entry.productId)],
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchProduct(String(entry.productId), signal),
    })),
  });

  // A pending query renders no row yet (the row appears when its data
  // lands); a 404 means the product is gone from the catalog; any other
  // failure (network, 5xx) must not read as "the product is gone" — the
  // row offers a retry instead. Errored and unavailable rows are excluded
  // from the total instead of crashing the cart.
  const rows = cartEntries.map((entry, index) => ({
    entry,
    state: productQueries[index],
  }));

  const total = rows.reduce((sum, row) => {
    const product = row.state.data;
    return product !== undefined && product.available
      ? sum + product.price.amount * row.entry.quantity
      : sum;
  }, 0);
  const totalKnown = rows.every((row) => row.state.isSuccess);

  const unavailableRow = (
    entryProductId: string,
    message: string,
    key: string,
    retry?: () => void,
  ) => (
    <Paper key={key} p="md" radius="md" withBorder data-testid="cart-item">
      <Group justify="space-between">
        <Stack gap={0}>
          <Text fw={600}>{message}</Text>
          {retry !== undefined && (
            <Button size="compact-sm" variant="outline" mt={4} onClick={retry}>
              Повторить
            </Button>
          )}
        </Stack>
        <Button
          variant="subtle"
          color="red"
          size="compact-sm"
          data-testid="cart-item-remove"
          onClick={() => remove(entryProductId)}
        >
          Убрать
        </Button>
      </Group>
    </Paper>
  );

  // Distinguishing "not loaded yet" from "genuinely empty" prevents the
  // false «Корзина пуста» flash on a deep link with items in storage.
  if (cartPending) {
    return (
      <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
        <Title order={1}>Корзина</Title>
      </main>
    );
  }

  if (cartEntries.length === 0) {
    return (
      <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
        <Title order={1}>Корзина</Title>
        <Alert color="yellow" title="Корзина пуста" mt="md" data-testid="cart-empty">
          <Text size="sm">
            В корзине пока ничего нет. Загляните в каталог — там всё внимание магазина.
          </Text>
          <Button component={Link} to="/catalog" size="xs" variant="outline" mt="sm">
            Перейти в каталог
          </Button>
        </Alert>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <Title order={1}>Корзина</Title>
      <Stack mt="md" gap="sm">
        {rows.map(({ entry, state }) => {
          const product = state.data;
          const rowKey = `cart-item-${entry.productId}`;

          if (state.isPending) {
            return null;
          }

          if (state.isError || product === undefined) {
            const isNotFound = state.error instanceof ApiError && state.error.status === 404;
            return unavailableRow(
              entry.productId,
              isNotFound ? 'Этого товара больше нет в каталоге.' : 'Не удалось загрузить товар.',
              rowKey,
              isNotFound ? undefined : () => state.refetch(),
            );
          }

          if (!product.available) {
            return unavailableRow(
              entry.productId,
              'Товар стал недоступным — оформить его нельзя.',
              rowKey,
            );
          }

          return (
            <Paper key={rowKey} p="md" radius="md" withBorder data-testid="cart-item">
              <Group justify="space-between" wrap="nowrap">
                <Stack gap={0} style={{ minWidth: 0 }}>
                  <Text fw={600}>{product.name}</Text>
                  <Text size="sm" c="dimmed">
                    {product.price.amount} ₽ × {entry.quantity}
                  </Text>
                </Stack>
                <Group gap="md">
                  <NumberInput
                    label="Кол-во"
                    min={1}
                    max={99}
                    w={90}
                    value={entry.quantity}
                    data-testid="cart-item-qty"
                    onChange={(value) => {
                      // A cleared field snaps back to the minimum: the store
                      // and the field never disagree about the quantity.
                      if (typeof value === 'number' && Number.isFinite(value)) {
                        setQuantity(entry.productId, value);
                      } else {
                        setQuantity(entry.productId, QTY_MIN);
                      }
                    }}
                  />
                  <Text fw={700} w={110} ta="right">
                    {product.price.amount * entry.quantity} ₽
                  </Text>
                  <Button
                    variant="subtle"
                    color="red"
                    size="compact-sm"
                    data-testid="cart-item-remove"
                    onClick={() => remove(entry.productId)}
                  >
                    Убрать
                  </Button>
                </Group>
              </Group>
            </Paper>
          );
        })}
      </Stack>
      <Group justify="flex-end" mt="lg">
        <Text size="lg">
          Итого:{' '}
          <Text component="span" fw={700} data-testid="cart-total">
            {totalKnown ? `${total} ₽` : '—'}
          </Text>
        </Text>
      </Group>
      <Group justify="flex-end" mt="md">
        {/* Checkout arrives with its own course step: the button is a stub
            until then and cannot navigate anywhere. */}
        <Button data-testid="cart-checkout" disabled>
          Оформить заказ
        </Button>
      </Group>
    </main>
  );
}
