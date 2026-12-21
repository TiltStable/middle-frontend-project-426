import { useState } from 'react';
import { Alert, Anchor, Button, Group, Text } from '@mantine/core';
import { Link, Outlet, useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { logout } from '../api/auth';
import { ApiError } from '../api/client';
import { useCart } from '../lib/cart';
import { useMe } from '../hooks/useMe';

// The top bar reflects the session state from /api/me: anonymous visitors
// see the signup/signin links, a signed-in user sees their account link and
// the sign-out button. The cart link is visible on every page; a non-empty
// cart shows its item count as a marker.
export default function Layout() {
  const { data: me } = useMe();
  const { data: cartEntries } = useCart();
  const cartCount = cartEntries?.length ?? 0;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [signoutError, setSignoutError] = useState<string | null>(null);

  const signout = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      // The server already deleted the session; the cache answer must agree
      // with it immediately, without waiting for a refetch.
      setSignoutError(null);
      queryClient.setQueryData(['me'], null);
      navigate('/');
    },
    // A failed logout leaves the session alive on the server: staying signed
    // in is the correct outcome, but the visitor must know their action did
    // not happen instead of watching the button silently do nothing.
    onError: (cause: unknown) => {
      setSignoutError(
        cause instanceof ApiError
          ? cause.problem.title
          : 'Не удалось выйти. Проверьте соединение и попробуйте ещё раз.',
      );
    },
  });

  return (
    <div>
      <Group
        justify="flex-start"
        gap="lg"
        px="xl"
        py="sm"
        style={{ borderBottom: '1px solid #dee2e6' }}
      >
        <Anchor component={Link} to="/" underline="never">
          Магазин комплектующих
        </Anchor>
        <Anchor component={Link} to="/catalog" underline="never" data-testid="nav-catalog">
          Каталог
        </Anchor>
        <Anchor component={Link} to="/cart" underline="never" data-testid="nav-cart">
          Корзина
          {cartCount > 0 && (
            <Text component="span" fw={700} ml={4}>
              ({cartCount})
            </Text>
          )}
        </Anchor>
        {me ? (
          <>
            <Anchor component={Link} to="/account" underline="never" data-testid="nav-account">
              Личный кабинет
            </Anchor>
            <Button
              variant="subtle"
              color="gray"
              data-testid="nav-signout"
              loading={signout.isPending}
              onClick={() => signout.mutate()}
            >
              Выйти
            </Button>
          </>
        ) : (
          <>
            <Anchor component={Link} to="/signup" underline="never" data-testid="nav-signup">
              Регистрация
            </Anchor>
            <Anchor component={Link} to="/signin" underline="never" data-testid="nav-signin">
              Вход
            </Anchor>
          </>
        )}
      </Group>
      {signoutError !== null && (
        <Alert color="red" withCloseButton onClose={() => setSignoutError(null)} mx="xl" mt="sm">
          {signoutError}
        </Alert>
      )}
      <Outlet />
    </div>
  );
}
