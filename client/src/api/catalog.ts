import type { components } from '../../../shared/api-types';

import { request } from './client';

export type Category = components['schemas']['Category'];
type ProductPage = components['schemas']['ProductPage'];
type Product = components['schemas']['Product'];

export async function fetchProduct(productId: string, signal?: AbortSignal): Promise<Product> {
  return request<Product>(`/api/products/${productId}`, { signal });
}

export interface ProductFilters {
  category?: string;
  q?: string;
  priceMin?: string;
  priceMax?: string;
  available?: boolean;
  page?: number;
}

export async function fetchCategories(signal?: AbortSignal): Promise<Category[]> {
  return request<Category[]>('/api/categories', { signal });
}

// The filters ride in the query string exactly as the URL carries them:
// the server validates them against the contract and answers 400 on
// garbage instead of the client second-guessing.
export async function fetchProducts(
  filters: ProductFilters,
  signal?: AbortSignal,
): Promise<ProductPage> {
  const search = new URLSearchParams();
  if (filters.category !== undefined && filters.category !== '') {
    search.set('category', filters.category);
  }
  if (filters.q !== undefined && filters.q !== '') {
    search.set('q', filters.q);
  }
  if (filters.priceMin !== undefined && filters.priceMin !== '') {
    search.set('priceMin', filters.priceMin);
  }
  if (filters.priceMax !== undefined && filters.priceMax !== '') {
    search.set('priceMax', filters.priceMax);
  }
  if (filters.available === true) {
    search.set('available', 'true');
  }
  if (filters.page !== undefined && filters.page > 1) {
    search.set('page', String(filters.page));
  }
  const queryString = search.toString();
  return request<ProductPage>(`/api/products${queryString ? `?${queryString}` : ''}`, { signal });
}
