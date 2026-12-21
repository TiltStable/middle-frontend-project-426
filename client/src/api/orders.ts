import type { components } from '../../../shared/api-types';

import { request } from './client';

type Order = components['schemas']['Order'];
type CreateOrderRequest = components['schemas']['CreateOrderRequest'];

export async function createOrder(
  payload: CreateOrderRequest,
  signal?: AbortSignal,
): Promise<Order> {
  return request<Order>('/api/orders', { method: 'POST', body: JSON.stringify(payload), signal });
}

export async function fetchOrders(signal?: AbortSignal): Promise<Order[]> {
  return request<Order[]>('/api/orders', { signal });
}

export async function fetchOrder(orderId: string, signal?: AbortSignal): Promise<Order> {
  return request<Order>(`/api/orders/${orderId}`, { signal });
}
