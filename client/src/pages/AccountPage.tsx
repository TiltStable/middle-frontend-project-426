import { Alert, Badge, Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate } from 'react-router';

import { fetchOrder, fetchOrders } from '../api/orders';
import { useMe } from '../hooks/useMe';

// The cabinet lists the buyer's own orders with status, date, snapshot
// lines and the purchase-time total. Foreign orders are unreachable by
// design (the server 404s them), and an empty history is a valid state.
export default function AccountPage() {
  const { data: me, isPending: mePending } = useMe();
  const ordersQuery = useQuery({
    queryKey: ['orders'],
    queryFn: ({ signal }) => fetchOrders(signal),
    enabled: me !== undefined && me !== null,
    retry: (failureCount, error) => {
      const status = (error as { status?: number }).status;
      return (status === undefined || status >= 500) && failureCount < 2;
    },
  });

  if (mePending) {
    return null;
  }

  if (me === undefined || me === null) {
    return <Navigate to="/signin" replace />;
  }

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <Title order={1}>Личный кабинет</Title>
      <Text mt="md">Вы вошли как {me.email}</Text>

      {ordersQuery.isError && (
        <Alert color="red" title="Не удалось загрузить заказы" mt="md">
          {ordersQuery.error instanceof Error ? ordersQuery.error.message : 'Попробуйте ещё раз.'}
          <Button
            size="xs"
            variant="outline"
            color="red"
            mt="sm"
            onClick={() => ordersQuery.refetch()}
          >
            Повторить
          </Button>
        </Alert>
      )}

      {ordersQuery.data !== undefined && ordersQuery.data.length === 0 && (
        <Alert color="blue" title="Заказов пока нет" mt="md" data-testid="account-orders-empty">
          Оформите первый заказ — он появится в этом списке.
        </Alert>
      )}

      {ordersQuery.data !== undefined && ordersQuery.data.length > 0 && (
        <Stack mt="md" gap="md" data-testid="account-orders">
          {ordersQuery.data.map((order) => (
            <Paper key={order.id} p="md" radius="md" withBorder data-testid="account-order-item">
              <Group justify="space-between" wrap="nowrap">
                <Text fw={600}>Заказ №{order.id}</Text>
                <Badge
                  color="green"
                  variant="light"
                  data-testid="order-status"
                  data-status={order.status}
                >
                  Оплачен
                </Badge>
              </Group>
              <Text size="sm" c="dimmed" mt={4}>
                от {new Date(order.createdAt).toLocaleString('ru-RU')}
              </Text>
              <OrderLines orderId={order.id} />
              <Text fw={700} mt="sm" data-testid="order-total">
                Итого: {order.total.amount} ₽
              </Text>
            </Paper>
          ))}
        </Stack>
      )}
    </main>
  );
}

// The order lines are collapsed by default: the toggle expands them into
// per-position rows with the purchase-time quantity and price.
function OrderLines({ orderId }: { orderId: string }) {
  const [expanded, setExpanded] = useState(false);
  const orderQuery = useQuery({
    queryKey: ['order', orderId],
    queryFn: ({ signal }) => fetchOrder(orderId, signal),
    enabled: expanded,
    retry: false,
  });

  return (
    <Stack gap="xs" mt="sm">
      <Button
        size="compact-sm"
        variant="subtle"
        data-testid="account-order-toggle"
        onClick={() => setExpanded((value) => !value)}
      >
        {expanded ? 'Скрыть состав' : 'Показать состав'}
      </Button>
      {expanded && orderQuery.isPending && (
        <Text size="sm" c="dimmed">
          Загрузка состава…
        </Text>
      )}
      {expanded && orderQuery.isError && (
        <Text size="sm" c="red">
          Не удалось загрузить состав заказа. Попробуйте свернуть и раскрыть ещё раз.
        </Text>
      )}
      {expanded &&
        orderQuery.data?.items.map((item) => (
          <Text key={item.productId} size="sm" data-testid="account-order-line">
            {item.productName} —{' '}
            <Text component="span" data-testid="account-order-line-qty">
              {item.quantity} шт.
            </Text>{' '}
            ×{' '}
            <Text component="span" data-testid="account-order-line-price">
              {item.priceAtPurchase.amount} ₽
            </Text>
          </Text>
        ))}
    </Stack>
  );
}
