import { useState } from 'react';
import type { FormEvent } from 'react';
import { Alert, Anchor, Button, Paper, Stack, TextInput, Title } from '@mantine/core';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { login } from '../api/auth';
import { ApiError, inputValue } from '../api/client';

// The login form shares the contract's Credentials schema: the server does
// the structural validation and answers business failures as problem titles.
export default function SignInPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const loginMutation = useMutation({ mutationFn: login });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    loginMutation.mutate(
      { email, password },
      {
        // The server opened a fresh session: sync the me cache immediately
        // so the navbar reflects the signed-in state on the next screen.
        onSuccess: (user) => {
          queryClient.setQueryData(['me'], user);
          navigate('/');
        },
        onError: (cause: unknown) => {
          setError(
            cause instanceof ApiError
              ? cause.problem.title
              : 'Не удалось войти. Попробуйте ещё раз.',
          );
        },
      },
    );
  };

  return (
    <main style={{ maxWidth: 420, margin: '0 auto', padding: 24 }}>
      <Paper withBorder shadow="sm" radius="md" p="xl">
        <Title order={1}>Вход</Title>
        <form noValidate onSubmit={handleSubmit}>
          <Stack mt="md">
            <TextInput
              label="Email"
              data-testid="auth-email"
              value={email}
              onChange={(event) => setEmail(inputValue(event))}
            />
            <TextInput
              label="Пароль"
              data-testid="auth-password"
              value={password}
              onChange={(event) => setPassword(inputValue(event))}
            />
            {error !== null && (
              <Alert color="red" data-testid="auth-error">
                {error}
              </Alert>
            )}
            <Button type="submit" data-testid="auth-submit" loading={loginMutation.isPending}>
              Войти
            </Button>
            <Anchor component={Link} to="/signup" size="sm" underline="never">
              Нет аккаунта? Регистрация
            </Anchor>
          </Stack>
        </form>
      </Paper>
    </main>
  );
}
