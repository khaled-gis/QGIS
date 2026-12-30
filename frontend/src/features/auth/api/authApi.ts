import { apiClient } from '@/lib/axios';
import type { ApiResponse, AuthUser } from '@/types/api';

export async function loginRequest(payload: { username: string; password: string }) {
  const { data } = await apiClient.post<ApiResponse<{ user: AuthUser }>>('/api/auth/login', payload);
  if (!data.success) throw new Error(data.error);
  return data.data.user;
}

export async function registerRequest(payload: { name: string; email: string; password: string }) {
  const { data } = await apiClient.post<ApiResponse<{ user: AuthUser }>>(
    '/api/auth/register',
    payload,
  );
  if (!data.success) throw new Error(data.error);
  return data.data.user;
}

export async function logoutRequest() {
  await apiClient.post('/api/auth/logout');
}

export async function fetchMe(): Promise<{ user: AuthUser; dataSource: 'mongodb' | 'seed' } | null> {
  try {
    const { data } = await apiClient.get<
      ApiResponse<{ user: AuthUser; dataSource: 'mongodb' | 'seed' }>
    >('/api/auth/me');
    if (!data.success) return null;
    return data.data;
  } catch {
    return null;
  }
}
