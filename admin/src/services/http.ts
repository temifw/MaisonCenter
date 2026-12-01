import axios from 'axios';
import { API_BASE_URL } from '../config/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add request interceptor for auth tokens
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Add response interceptor for error handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // An expired/invalid session anywhere sends staff back to sign-in.
    // Not for the login call itself: a wrong password is also a 401, and
    // reloading the page would hide the error message.
    const isLoginCall = error.config?.url?.includes('/auth/login');
    if (error.response?.status === 401 && !isLoginCall) {
      localStorage.removeItem('authToken');
      localStorage.removeItem('authUser');
      window.location.href = '/admin/sign-in';
    }
    return Promise.reject(error);
  }
);

export default apiClient;

// Pull the API's { error } message out of a failed request, if there is one.
export function apiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as { error?: unknown } | undefined)?.error;
    if (typeof msg === 'string' && msg) return msg;
  }
  return fallback;
}
