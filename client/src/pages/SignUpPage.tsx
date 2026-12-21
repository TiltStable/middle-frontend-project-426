import { useState } from 'react';
import type { FormEvent } from 'react';
import { Alert, Anchor, Button, Paper, Stack, TextInput, Title } from '@mantine/core';
import { Link, useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { signup } from '../api/auth';
import { ApiError, inputValue } from '../api/client';

// The registration form: server-side schema validation is the structural
// gate, business failures (email taken) arrive as problem titles.
export default function SignUpPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const signupMutation = useMutation({ mutationFn: signup });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    signupMutation.mutate(
      { email, password },
      {
        // The server opened the session: the me cache must agree right now,
        // not after an eventual refetch, or the navbar keeps showing the
        // anonymous links on the next screen.
        onSuccess: (user) => {
          queryClient.setQueryData(['me'], user);
          navigate('/');
        },
        onError: (cause: unknown) => {
          setError(
            cause instanceof ApiError
              ? cause.problem.title
              : 'Не удалось зарегистрироваться. Попробуйте ещё раз.',
          );
        },
      },
    );
  };

  return (
    <main style={{ maxWidth: 420, margin: '0 auto', padding: 24 }}>
      <Paper withBorder shadow="sm" radius="md" p="xl">
        <Title order={1}>Регистрация</Title>
        <form noValidate onSubmit={handleSubmit}>
          <Stack mt="md">
            <TextInput
              label="Email"
              placeholder="ivan@example.com"
              data-testid="auth-email"
              value={email}
              onChange={(event) => setEmail(inputValue(event))}
            />
            <TextInput
              label="Пароль"
              placeholder="минимум 6 символов"
              data-testid="auth-password"
              value={password}
              onChange={(event) => setPassword(inputValue(event))}
            />
            {error !== null && (
              <Alert color="red" data-testid="auth-error">
                {error}
              </Alert>
            )}
            <Button type="submit" data-testid="auth-submit" loading={signupMutation.isPending}>
              Зарегистрироваться
            </Button>
            <Anchor component={Link} to="/signin" size="sm">
              Уже есть аккаунт? Войти
            </Anchor>
          </Stack>
        </form>
      </Paper>
    </main>
  );
}
