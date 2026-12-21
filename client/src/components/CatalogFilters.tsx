import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Button, Checkbox, NumberInput, Stack, Text, TextInput } from '@mantine/core';

import { inputValue } from '../api/client';
import type { Category } from '../api/catalog';

export interface CommittedFilters {
  category: string;
  q: string;
  priceMin: string;
  priceMax: string;
  available: boolean;
}

interface CatalogFiltersProps {
  committed: CommittedFilters;
  categories: Category[];
  // Commits a batch of filter values into the URL: every change drops the
  // page number, because the filter applies to the whole result set.
  onCommit: (updates: Record<string, string | null>) => void;
}

const DEBOUNCE_MS = 300;

// The controls render their own draft state so they respond on the very
// click/keystroke; the URL stays the source of truth for the request and is
// updated a beat later (instantly for discrete controls, after a 300 ms
// pause for text inputs — a word typed without pauses commits once).
export default function CatalogFilters({ committed, categories, onCommit }: CatalogFiltersProps) {
  const [category, setCategory] = useState(committed.category);
  const [q, setQ] = useState(committed.q);
  const [priceMin, setPriceMin] = useState(committed.priceMin);
  const [priceMax, setPriceMax] = useState(committed.priceMax);
  const [available, setAvailable] = useState(committed.available);

  // The debounce batches text-input updates in a ref and always calls the
  // latest onCommit: a discrete commit (checkbox, category, pagination)
  // landing inside the 300 ms window flushes the pending batch in the same
  // navigation instead of being silently overwritten by a stale closure.
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<Record<string, string | null>>({});
  const onCommitRef = useRef(onCommit);
  useEffect(() => {
    onCommitRef.current = onCommit;
  });

  useEffect(
    () => () => {
      if (debounceRef.current !== null) {
        clearTimeout(debounceRef.current);
      }
    },
    [],
  );

  // Back/forward and reloads change the URL without touching this component:
  // the drafts follow the committed values whenever they differ. The pending
  // debounce batch and its timer are dropped on any committedKey change —
  // an external navigation (back/forward) must never be followed by a ghost
  // commit from an older draft.
  const committedKey = `${committed.category}|${committed.q}|${committed.priceMin}|${committed.priceMax}|${String(committed.available)}`;
  useEffect(() => {
    // Mirroring external URL changes (back/forward, shared links) into the
    // drafts is the standard URL-as-source-of-truth pattern: the drafts make
    // the controls respond instantly, ahead of the request.
    // eslint-disable-next-line react/set-state-in-effect
    setCategory(committed.category);
    setQ(committed.q);
    setPriceMin(committed.priceMin);
    setPriceMax(committed.priceMax);
    setAvailable(committed.available);
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    pendingRef.current = {};
    // eslint-disable-next-line react-hooks/exhaustive-deps, react/set-state-in-effect
  }, [committedKey]);

  const commitNow = (updates: Record<string, string | null>) => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const merged = { ...pendingRef.current, ...updates };
    pendingRef.current = {};
    onCommitRef.current(merged);
  };

  const commitDebounced = (updates: Record<string, string | null>) => {
    Object.assign(pendingRef.current, updates);
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      const merged = { ...pendingRef.current };
      pendingRef.current = {};
      onCommitRef.current(merged);
    }, DEBOUNCE_MS);
  };

  const reset = () => {
    setCategory('');
    setQ('');
    setPriceMin('');
    setPriceMax('');
    setAvailable(false);
    commitNow({ category: null, q: null, priceMin: null, priceMax: null, available: null });
  };

  // A native select: the value doubles as the URL parameter, and native
  // options keep the control testable with plain selectOption semantics.
  return (
    <Stack gap="md" data-testid="catalog-filters">
      <Text fw={600}>Фильтры</Text>
      <Text component="label" fw={500} size="sm" style={{ display: 'block' }}>
        Категория
        <select
          data-testid="filter-category"
          value={category}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setCategory(next);
            commitNow({ category: next === '' ? null : next });
          }}
          style={{ display: 'block', width: '100%', marginTop: 8, padding: '8px 12px' }}
        >
          <option value="">Все категории</option>
          {categories.map((categoryItem) => (
            <option key={categoryItem.slug} value={categoryItem.slug}>
              {categoryItem.name}
            </option>
          ))}
        </select>
      </Text>
      <TextInput
        label="Поиск по названию"
        placeholder="например, ryzen"
        data-testid="filter-search"
        value={q}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const next = inputValue(event);
          setQ(next);
          commitDebounced({ q: next === '' ? null : next });
        }}
      />
      <NumberInput
        label="Цена от"
        placeholder="0"
        data-testid="filter-price-min"
        value={priceMin === '' ? undefined : Number(priceMin)}
        onChange={(value) => {
          const next = value === undefined || value === '' ? '' : String(value);
          setPriceMin(next);
          commitDebounced({ priceMin: next === '' ? null : next });
        }}
      />
      <NumberInput
        label="Цена до"
        placeholder="999999"
        data-testid="filter-price-max"
        value={priceMax === '' ? undefined : Number(priceMax)}
        onChange={(value) => {
          const next = value === undefined || value === '' ? '' : String(value);
          setPriceMax(next);
          commitDebounced({ priceMax: next === '' ? null : next });
        }}
      />
      <Checkbox
        label="Только в наличии"
        data-testid="filter-available"
        checked={available}
        onChange={(event) => {
          const next = event.currentTarget.checked;
          setAvailable(next);
          commitNow({ available: next ? 'true' : null });
        }}
      />
      <Button variant="outline" data-testid="filter-reset" onClick={reset}>
        Сбросить фильтры
      </Button>
    </Stack>
  );
}
