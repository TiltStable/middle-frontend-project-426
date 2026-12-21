import type { components } from '../../../shared/api-types';

import { request } from './client';

type User = components['schemas']['User'];
type Credentials = components['schemas']['Credentials'];

export async function signup(credentials: Credentials): Promise<User> {
  return request<User>('/api/users', { method: 'POST', body: JSON.stringify(credentials) });
}

export async function login(credentials: Credentials): Promise<User> {
  return request<User>('/api/session', { method: 'POST', body: JSON.stringify(credentials) });
}

export async function logout(): Promise<void> {
  return request<void>('/api/session', { method: 'DELETE' });
}

// Answers 401 with a problem when nobody is signed in; the hook turns that
// into a null user instead of an error state.
export async function fetchMe(): Promise<User> {
  return request<User>('/api/me');
}
