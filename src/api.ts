// Small fetch wrapper around the Suparmall Workforce OS API (/api/v1).
// Keeps the access token in memory-backed localStorage, refreshes it once on 401 and
// raises a typed ApiError carrying the backend's stable error codes.

import { mockRequest } from './demo';

const BASE = (import.meta as any).env?.VITE_API_BASE_URL || '/api/v1';
const DEMO = ((import.meta as any).env?.VITE_DEMO_MODE ?? 'true') !== 'false';
const ACCESS_KEY = 'swos.access';
const REFRESH_KEY = 'swos.refresh';

export class ApiError extends Error {
  status: number;
  code: string;
  details: any;
  constructor(status: number, code: string, message: string, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const tokenStore = {
  access: () => {
    try { return localStorage.getItem(ACCESS_KEY); } catch { return null; }
  },
  refresh: () => {
    try { return localStorage.getItem(REFRESH_KEY); } catch { return null; }
  },
  set: (tokens: { accessToken?: string | null; refreshToken?: string | null }) => {
    try {
      if (tokens.accessToken !== undefined && tokens.accessToken !== null) localStorage.setItem(ACCESS_KEY, tokens.accessToken);
      if (tokens.refreshToken !== undefined && tokens.refreshToken !== null) localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
    } catch { /* storage unavailable */ }
  },
  clear: () => {
    try { localStorage.removeItem(ACCESS_KEY); localStorage.removeItem(REFRESH_KEY); } catch { /* ignore */ }
  },
};

let onAuthLost: (() => void) | null = null;
export function setAuthLostHandler(fn: (() => void) | null) { onAuthLost = fn; }

let refreshing: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = tokenStore.refresh();
  if (!refreshToken) return null;
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await fetch(`${BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        tokenStore.set({ accessToken: data.accessToken, refreshToken: data.refreshToken });
        return data.accessToken as string;
      } catch {
        return null;
      } finally {
        // Allow a new refresh attempt on the next 401 after this one settles.
        setTimeout(() => { refreshing = null; }, 0);
      }
    })();
  }
  return refreshing;
}

export interface RequestOptions {
  method?: string;
  body?: any;
  auth?: boolean;
  retry?: boolean;
  signal?: AbortSignal;
}

export async function request<T = any>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (DEMO) return mockRequest<T>(path, opts as any);
  const { method = 'GET', body, auth = true, retry = true, signal } = opts;
  const headers: Record<string, string> = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (auth) {
    const token = tokenStore.access();
    if (token) headers.authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the Suparmall API. Is the backend running on port 4000?');
  }

  if (res.status === 401 && auth && retry) {
    const fresh = await refreshAccessToken();
    if (fresh) return request<T>(path, { ...opts, retry: false });
    tokenStore.clear();
    onAuthLost?.();
  }

  const text = await res.text();
  let data: any = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  if (!res.ok) {
    const err = data?.error;
    const message = typeof err === 'string'
      ? err
      : err?.message || (res.status === 413 ? 'The request is too large (evidence files must be small in this pilot).' : `Request failed (${res.status})`);
    throw new ApiError(res.status, err?.code || `HTTP_${res.status}`, message, err?.details);
  }
  return data as T;
}

export const api = {
  get: <T = any>(path: string, opts: Omit<RequestOptions, 'method' | 'body'> = {}) => request<T>(path, { ...opts, method: 'GET' }),
  post: <T = any>(path: string, body: any = {}, opts: Omit<RequestOptions, 'method' | 'body'> = {}) => request<T>(path, { ...opts, method: 'POST', body }),
  patch: <T = any>(path: string, body: any = {}, opts: Omit<RequestOptions, 'method' | 'body'> = {}) => request<T>(path, { ...opts, method: 'PATCH', body }),
  del: <T = any>(path: string, opts: Omit<RequestOptions, 'method' | 'body'> = {}) => request<T>(path, { ...opts, method: 'DELETE' }),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something unexpected happened';
}

/** Shorthand for `{ message }` state updates from API errors. */
export function errorCode(err: unknown): string {
  return err instanceof ApiError ? err.code : '';
}

export function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}
