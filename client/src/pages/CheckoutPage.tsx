import { useState } from 'react';
import type { FormEvent } from 'react';
import { Alert, Button, Center, Loader, Paper, Stack, Text, TextInput, Title } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { Navigate, useNavigate } from 'react-router';

import { createOrder } from '../api/orders';
import { ApiError } from '../api/client';
import type { ProblemBody } from '../api/client';
import { useCart, useCartMutations } from '../lib/cart';
import { useMe } from '../hooks/useMe';

// Checkout is authorized-only and requires a non-empty cart: both guards
// redirect after the data settles, never during the loading flash.
export default function CheckoutPage() {
  const { data: me, isPending: mePending } = useMe();
  const { data: entries, isPending: cartPending } = useCart();
  const { clear } = useCartMutations();
  const navigate = useNavigate();

  const [method, setMethod] = useState('delivery');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [error, setError] = useState<ProblemBody | null>(null);
  // Set once the order is placed: router state updates are startTransition
  // deferred, so a cleared cart could render this page's guards before the
  // navigation to the success page commits and bounce the user to /cart.
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);

  const createOrderMutation = useMutation({
    mutationFn: ({ signal }: { signal?: AbortSignal }) =>
      createOrder(
        {
          items: (entries ?? []).map((entry) => ({
            productId: entry.productId,
            quantity: entry.quantity,
          })),
          shipping: {
            method,
            recipientName,
            phone,
            // pickup orders carry no address: the field is not rendered
            ...(method === 'delivery' && address !== '' ? { address } : {}),
          },
        },
        signal,
      ),
    onSuccess: (order) => {
      // The order is the new source of truth for its lines: the cart has
      // served its purpose and is emptied for the next purchase.
      setPlacedOrderId(order.id);
      navigate(`/orders/${order.id}/success`);
      clear();
    },
    onError: (cause: unknown) => {
      if (cause instanceof ApiError && cause.status === 401) {
        navigate('/signin');
        return;
      }
      if (cause instanceof ApiError) {
        setError(cause.problem);
        return;
      }
      // request() throws plain Errors for network failures and unexpected
      // responses: their messages are user-facing, so surface them instead
      // of leaving the submit silent.
      setError({
        status: 0,
        type: '/problems/unknown',
        title: cause instanceof Error ? cause.message : 'Не удалось оформить заказ',
      });
    },
  });

  if (placedOrderId !== null) {
    return null;
  }

  if (mePending || cartPending) {
    return (
      <main style={{ maxWidth: 640, margin: '0 auto', padding: 24 }}>
        <Center mt="xl">
          <Loader />
        </Center>
      </main>
    );
  }

  if (me === undefined || me === null) {
    return <Navigate to="/signin" replace />;
  }

  if ((entries ?? []).length === 0) {
    return <Navigate to="/cart" replace />;
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    createOrderMutation.mutate({});
  };

  const unavailable = error?.unavailableProductIds ?? [];

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: 24 }}>
      <Title order={1}>Оформление заказа</Title>
      {error !== null && (
        <Alert color="red" title={error.title} mt="md" data-testid="order-error">
          <Stack gap={4}>
            {error.detail !== undefined && <Text size="sm">{error.detail}</Text>}
            {unavailable.length > 0 && (
              <Text size="sm">Проблемные товары: {unavailable.join(', ')}</Text>
            )}
          </Stack>
        </Alert>
      )}
      <form onSubmit={submit} data-testid="checkout-form" noValidate>
        <Paper withBorder p="md" radius="md" mt="md">
          <Stack gap="sm">
            <Text fw={600}>Получение</Text>
            {/* A native select: its values are the API method names, so the
                choice is driven by value, not by display text. */}
            <Text component="label" fw={500} size="sm" style={{ display: 'block' }}>
              Способ получения
              <select
                data-testid="checkout-method"
                value={method}
                onChange={(event) => setMethod(event.currentTarget.value)}
                style={{ display: 'block', width: '100%', marginTop: 8, padding: '8px 12px' }}
              >
                <option value="delivery">Доставка</option>
                <option value="pickup">Самовывоз</option>
              </select>
            </Text>
            <TextInput
              label="Имя получателя"
              data-testid="checkout-name"
              value={recipientName}
              onChange={(event) => setRecipientName(event.currentTarget.value)}
            />
            <TextInput
              label="Телефон"
              placeholder="+7 900 000-00-00"
              data-testid="checkout-phone"
              value={phone}
              onChange={(event) => setPhone(event.currentTarget.value)}
            />
            {method === 'delivery' && (
              <TextInput
                label="Адрес доставки"
                placeholder="Город не спрашиваем — улица, дом, квартира"
                data-testid="checkout-address"
                value={address}
                onChange={(event) => setAddress(event.currentTarget.value)}
              />
            )}
          </Stack>
        </Paper>
        <Button
          type="submit"
          mt="md"
          data-testid="checkout-submit"
          loading={createOrderMutation.isPending}
        >
          Оформить заказ
        </Button>
      </form>
    </main>
  );
}
