import { useQuery, useQueryClient } from '@tanstack/react-query';

// The cart is the one client-owned state in the project (course blueprint):
// localStorage holds ONLY product ids and quantities — names and prices are
// fetched fresh from the catalog on every read, so a price change while a
// product sits in the cart is visible immediately. Ids are the contract's
// string ids.
export interface CartEntry {
  productId: string;
  quantity: number;
}

const STORAGE_KEY = 'cart';
export const QTY_MIN = 1;
export const QTY_MAX = 99;

// Garbage from a stale or hand-edited storage must never crash the cart:
// non-arrays, non-numeric ids and broken quantities are dropped or clamped,
// duplicate entries for one product are merged (the merged sum is clamped,
// not each part). Drops and parse failures warn once per read so a "my cart
// disappeared" report is diagnosable.
const readCartFromStorage = (): CartEntry[] => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(raw)) {
      console.warn('[cart] stored cart is not an array, resetting to empty');
      return [];
    }

    const byProductId = new Map<string, CartEntry>();
    let dropped = 0;
    for (const entry of raw) {
      if (entry === null || typeof entry !== 'object') {
        dropped += 1;
        continue;
      }
      const productId = (entry as { productId?: unknown }).productId;
      if (typeof productId !== 'string' || !/^\d+$/.test(productId)) {
        dropped += 1;
        continue;
      }
      const quantity = Number((entry as { quantity?: unknown }).quantity);
      if (!Number.isFinite(quantity)) {
        dropped += 1;
        continue;
      }
      const safeQuantity = Math.min(QTY_MAX, Math.max(QTY_MIN, Math.round(quantity)));
      const existing = byProductId.get(productId);
      const mergedQuantity = Math.min(QTY_MAX, (existing?.quantity ?? 0) + safeQuantity);
      byProductId.set(productId, { productId, quantity: mergedQuantity });
    }
    if (dropped > 0) {
      console.warn(`[cart] dropped ${dropped} malformed entries from stored cart`);
    }
    return [...byProductId.values()];
  } catch (error) {
    console.warn('[cart] failed to parse stored cart, resetting to empty:', error);
    return [];
  }
};

// Returns false when the storage refuses the write (disabled storage, quota):
// the cache is deliberately NOT updated, so the UI keeps showing the last
// persisted state instead of phantom entries.
const writeCart = (
  queryClient: ReturnType<typeof useQueryClient>,
  entries: CartEntry[],
): boolean => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('[cart] failed to persist cart to localStorage:', error);
    return false;
  }
  queryClient.setQueryData(['cart'], entries);
  return true;
};

// localStorage is the source of truth; the query cache is its mirror. The
// Layout keeps an observer mounted for the whole session, and even after a
// cache eviction the queryFn re-reads the storage. Writes re-read the
// storage too: another tab may have changed it since this page loaded.
export function useCart() {
  return useQuery({ queryKey: ['cart'], queryFn: readCartFromStorage });
}

export function useCartMutations() {
  const queryClient = useQueryClient();

  const currentEntries = (): CartEntry[] => readCartFromStorage();

  const add = (productId: string): boolean => {
    const entries = currentEntries();
    const existing = entries.find((entry) => entry.productId === productId);
    const next = existing
      ? entries.map((entry) =>
          entry.productId === productId
            ? { ...entry, quantity: Math.min(QTY_MAX, entry.quantity + 1) }
            : entry,
        )
      : [...entries, { productId, quantity: 1 }];
    return writeCart(queryClient, next);
  };

  const setQuantity = (productId: string, quantity: number): boolean => {
    const safeQuantity = Math.min(QTY_MAX, Math.max(QTY_MIN, Math.round(quantity)));
    const next = currentEntries().map((entry) =>
      entry.productId === productId ? { ...entry, quantity: safeQuantity } : entry,
    );
    return writeCart(queryClient, next);
  };

  const remove = (productId: string): boolean => {
    const next = currentEntries().filter((entry) => entry.productId !== productId);
    return writeCart(queryClient, next);
  };

  // Empties the cart after a successful checkout: storage and cache go
  // back to the valid empty state together. A refused write still clears
  // the cache: the order is committed server-side, so showing the ordered
  // items as still-in-cart would invite a duplicate purchase.
  const clear = (): boolean => {
    const persisted = writeCart(queryClient, []);
    if (!persisted) {
      queryClient.setQueryData(['cart'], []);
    }
    return persisted;
  };

  return { add, setQuantity, remove, clear };
}
