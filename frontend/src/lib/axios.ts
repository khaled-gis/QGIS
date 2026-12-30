import axios from 'axios';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 25000,
});

let onUnauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorizedHandler = fn;
}

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl: string = error?.config?.url || '';
    const isAuthCheck = reqUrl.includes('/api/auth/me') || reqUrl.includes('/api/auth/login');
    if (status === 401 && !isAuthCheck && onUnauthorizedHandler) {
      onUnauthorizedHandler();
    }
    return Promise.reject(error);
  },
);
