import axios, { type AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import type { ApiErrorBody, ApiSuccess, Paged } from '@/types';

export const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

/**
 * The access token lives only in memory (never localStorage) to limit XSS
 * exposure. The long-lived refresh token is an httpOnly cookie the browser
 * sends to /api/auth/refresh automatically.
 */
let accessToken: string | null = null;
const listeners = new Set<(token: string | null) => void>();

export const tokenStore = {
  get: () => accessToken,
  set(token: string | null) {
    accessToken = token;
    listeners.forEach((l) => l(token));
  },
  subscribe(fn: (token: string | null) => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

let onSessionExpired: () => void = () => undefined;
export const setSessionExpiredHandler = (fn: () => void) => {
  onSessionExpired = fn;
};

export const http = axios.create({
  baseURL: `${API_BASE}/api`,
  withCredentials: true,
  timeout: 30_000,
});

http.interceptors.request.use((config) => {
  if (accessToken) config.headers.set('Authorization', `Bearer ${accessToken}`);
  return config;
});

// Single-flight refresh so parallel 401s trigger only one refresh request.
let refreshing: Promise<string | null> | null = null;
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= axios
    .post<ApiSuccess<{ accessToken: string }>>(`${API_BASE}/api/auth/refresh`, null, { withCredentials: true, timeout: 20_000 })
    .then((r) => {
      tokenStore.set(r.data.data.accessToken);
      return r.data.data.accessToken;
    })
    .catch(() => {
      tokenStore.set(null);
      return null;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

type RetryConfig = InternalAxiosRequestConfig & { _retried?: boolean };

http.interceptors.response.use(undefined, async (error: AxiosError<ApiErrorBody>) => {
  const config = error.config as RetryConfig | undefined;
  const status = error.response?.status;
  const isAuthCall =
    config?.url?.startsWith('/auth/login') || config?.url?.startsWith('/auth/register') || config?.url?.startsWith('/auth/refresh');
  if (status === 401 && config && !config._retried && !isAuthCall && accessToken) {
    config._retried = true;
    const token = await refreshAccessToken();
    if (token) {
      config.headers.set('Authorization', `Bearer ${token}`);
      return http(config);
    }
    onSessionExpired();
  }
  return Promise.reject(error);
});

// ------------------------------------------------------------------ helpers
export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  return (await http.get<ApiSuccess<T>>(url, config)).data.data;
}
export async function getPaged<T>(url: string, config?: AxiosRequestConfig): Promise<Paged<T>> {
  const res = (await http.get<ApiSuccess<T[]>>(url, config)).data;
  return { items: res.data, meta: res.meta! };
}
export async function post<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  return (await http.post<ApiSuccess<T>>(url, body, config)).data.data;
}
export async function patch<T>(url: string, body?: unknown): Promise<T> {
  return (await http.patch<ApiSuccess<T>>(url, body)).data.data;
}
export async function del<T>(url: string): Promise<T> {
  return (await http.delete<ApiSuccess<T>>(url)).data.data;
}
export async function upload<T>(url: string, file: File, onProgress?: (pct: number) => void): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  return (
    await http.post<ApiSuccess<T>>(url, form, {
      timeout: 120_000,
      onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
    })
  ).data.data;
}

/** Removes empty values so query strings stay clean. Arrays become comma-separated lists. */
export function toParams(obj: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    out[k] = Array.isArray(v) ? v.join(',') : String(v);
  }
  return out;
}

// ------------------------------------------------------------------ errors
export interface ParsedError {
  status?: number;
  code: string;
  message: string;
  fields: Record<string, string>;
}

export function parseError(err: unknown): ParsedError {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiErrorBody | undefined;
    if (body?.error) {
      const fields: Record<string, string> = {};
      for (const d of body.error.details ?? []) if (d.path && !fields[d.path]) fields[d.path] = d.message;
      return { status: err.response?.status, code: body.error.code, message: body.error.message, fields };
    }
    if (err.code === 'ECONNABORTED') return { code: 'TIMEOUT', message: 'The request timed out. Please try again.', fields: {} };
    if (!err.response) return { code: 'NETWORK', message: 'Cannot reach the server. Check your connection and try again.', fields: {} };
    return { status: err.response.status, code: 'HTTP_ERROR', message: `Request failed (${err.response.status})`, fields: {} };
  }
  return { code: 'UNKNOWN', message: err instanceof Error ? err.message : 'Something went wrong', fields: {} };
}

export const errorMessage = (err: unknown) => parseError(err).message;
