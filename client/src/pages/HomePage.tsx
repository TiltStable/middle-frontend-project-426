import { Anchor, Group, Title } from '@mantine/core';
import { Link } from 'react-router';

// Placeholder home: the promo blocks arrive with the catalog step.
export default function HomePage() {
  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 24 }}>
      <Title order={1}>Магазин комплектующих для ПК</Title>
      <Group gap="sm" mt="md">
        <Anchor component={Link} to="/signup" underline="never">
          Регистрация
        </Anchor>
        <Anchor component={Link} to="/signin" underline="never">
          Вход
        </Anchor>
      </Group>
    </main>
  );
}
