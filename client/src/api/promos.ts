import type { components } from '../../../shared/api-types';

import { request } from './client';

type Promo = components['schemas']['Promo'];

export async function fetchPromos(signal?: AbortSignal): Promise<Promo[]> {
  return request<Promo[]>('/api/promos', { signal });
}
