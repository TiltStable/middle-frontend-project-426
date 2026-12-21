import { Alert, Group, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router';

import { ApiError } from '../api/client';
import { fetchOrder } from '../api/orders';
import { useMe } from '../hooks/useMe';

// The purchase confirmation: status, snapshot lines and the total of the
// order that was just created. Authorized-only like the cabinet.
export default function OrderSuccessPage() {
  const { orderId } = useParams();
  const { data: me, isPending: mePending } = useMe();
  const orderQuery = useQuery({
    queryKey: ['order', orderId],
    queryFn: ({ signal }) => fetchOrder(orderId ?? '', signal),
    enabled: me !== undefined && me !== null,
    retry: (failureCount, error) => {
      const status = (error as { status?: number }).status;
      return (status === undefined || status >= 500) && failureCount < 2;
    },
  });

  // A disabled query stays pending forever, so the auth gate must come
  // first: an anonymous visitor would otherwise be stuck on a blank page
  // instead of being redirected to /signin.
  if (mePending) {
    return null;
  }

  if (me === undefined || me === null) {
    return <Navigate to="/signin" replace />;
  }

  if (orderQuery.isPending) {
    return null;
  }

  if (orderQuery.isError || orderQuery.data === undefined) {
    const isNotFound = orderQuery.error instanceof ApiError && orderQuery.error.status === 404;
    return (
      <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
        <Alert color="red" title={isNotFound ? 'Заказ не найден' : 'Не удалось загрузить заказ'}>
          {isNotFound
            ? 'Такого заказа нет — возможно, ссылка устарела.'
            : 'Проверьте соединение и попробуйте ещё раз.'}
        </Alert>
      </main>
    );
  }

  const order = orderQuery.data;

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <div data-testid="order-success">
        <Title order={1}>Заказ оформлен</Title>
        <Text mt="md">Заказ №{order.id} оплачен и передан в сборку. Спасибо за покупку!</Text>
        <Stack mt="lg" gap="sm">
          {order.items.map((item) => (
            <Group key={item.productId} justify="space-between" wrap="nowrap">
              <Text style={{ minWidth: 0 }}>
                {item.productName} — {item.quantity} шт.
              </Text>
              <Text fw={700} style={{ flexShrink: 0 }}>
                {item.priceAtPurchase.amount * item.quantity} ₽
              </Text>
            </Group>
          ))}
        </Stack>
        <Group justify="flex-end" mt="lg">
          <Text size="lg" fw={700} data-testid="order-total">
            Итого: {order.total.amount} ₽
          </Text>
        </Group>
        <Text size="sm" c="dimmed" mt="sm">
          Способ получения: {order.shipping.method === 'delivery' ? 'доставка' : 'самовывоз'}
          {order.shipping.address !== undefined
            ? `, ${order.shipping.address}`
            : ' — пункт выдачи на месте'}
        </Text>
        <Text size="sm" c="dimmed">
          История заказов — в личном кабинете.
        </Text>
      </div>
    </main>
  );
}
