import { Button, Group, Text } from '@mantine/core';

import type { components } from '../../../shared/api-types';

type PageMeta = components['schemas']['PageMeta'];

interface CatalogPaginationProps {
  meta: PageMeta;
  onPageChange: (page: number) => void;
}

export default function CatalogPagination({ meta, onPageChange }: CatalogPaginationProps) {
  return (
    <Group justify="center" mt="lg" gap="md" data-testid="catalog-pagination">
      {meta.page > 1 && (
        <Button
          variant="default"
          data-testid="catalog-page-prev"
          onClick={() => onPageChange(meta.page - 1)}
        >
          Назад
        </Button>
      )}
      <Text>
        Страница {meta.page} из {meta.totalPages}
      </Text>
      {meta.page < meta.totalPages && (
        <Button
          variant="default"
          data-testid="catalog-page-next"
          onClick={() => onPageChange(meta.page + 1)}
        >
          Вперёд
        </Button>
      )}
    </Group>
  );
}
