import { Alert, Button, Text, Title } from '@mantine/core';
import { Navigate } from 'react-router';

import { ApiError } from '../api/client';
import { useMe } from '../hooks/useMe';

// The account page is the first route behind the authorization wall: an
// anonymous visitor is redirected to the sign-in page no matter how they
// got here (link, bookmark, direct address). Only the contract's 401 means
// "not signed in" — a server or network failure is an error state with a
// retry, never a silent redirect to the login form.
export default function AccountPage() {
  const { data: me, isPending, error, refetch } = useMe();

  if (isPending) {
    return null;
  }

  if (error instanceof ApiError && error.status === 401) {
    return <Navigate to="/signin" replace />;
  }

  if (error !== null && error !== undefined) {
    return (
      <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
        <Alert color="red" title="Не удалось проверить вход">
          <Text size="sm">Сервер недоступен или вернул ошибку.</Text>
          <Button size="xs" variant="outline" color="red" mt="sm" onClick={() => refetch()}>
            Повторить
          </Button>
        </Alert>
      </main>
    );
  }

  if (me === undefined || me === null) {
    return <Navigate to="/signin" replace />;
  }

  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <Title order={1}>Личный кабинет</Title>
      <Text mt="md">Вы вошли как {me.email}</Text>
      <Alert color="blue" mt="md">
        История заказов появится после шага оформления заказа.
      </Alert>
    </main>
  );
}
