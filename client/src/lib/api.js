import axios from 'axios';
import { useAuthStore, hasSessionHint } from '@/stores/authStore';
import { getGuestId } from './guestId';

export const API_ORIGIN = import.meta.env.VITE_API_URL || '';
const BASE = `${API_ORIGIN}/api/v1`;

/** Files we serve ourselves come back as /api/v1/... paths: make them absolute when the API lives elsewhere. */
export const assetUrl = (url) => (url && url.startsWith('/api/') ? `${API_ORIGIN}${url}` : url);

/** Normalised error thrown by every API call: { status, code, message, fields }. */
export class ApiError extends Error {
  constructor({ status = 0, code = 'NETWORK', message, fields }) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const toApiError = (error) => {
  if (error instanceof ApiError) return error;
  const body = error.response?.data?.error;
  if (body) return new ApiError({ status: error.response.status, ...body });
  if (error.code === 'ECONNABORTED') return new ApiError({ code: 'TIMEOUT', message: 'This is taking longer than usual. Please try again.' });
  return new ApiError({ message: "We couldn't reach North Wear. Check your connection and try again." });
};

export const http = axios.create({ baseURL: BASE, withCredentials: true, timeout: 20_000 });

http.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // Keeps a guest's bag theirs even where the browser blocks the API's guest cookie.
  const guest = getGuestId();
  if (guest) config.headers['X-Guest-Id'] = guest;
  return config;
});

/* Single-flight refresh: many 401s at once trigger only one refresh call. */
let refreshing = null;
export function refreshSession() {
  if (!refreshing) {
    refreshing = axios
      .post(`${BASE}/auth/refresh`, null, { withCredentials: true, timeout: 15_000 })
      .then((res) => {
        const { user, accessToken } = res.data.data;
        useAuthStore.getState().setSession(user, accessToken);
        return accessToken;
      })
      .catch((err) => {
        useAuthStore.getState().clearSession();
        throw toApiError(err);
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

const RETRYABLE = ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'UNAUTHENTICATED'];

http.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config || {};
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;
    const isAuthCall = original.url?.startsWith('/auth/') && !original.url?.startsWith('/auth/me');
    if (status === 401 && RETRYABLE.includes(code) && !original._retried && !isAuthCall && hasSessionHint()) {
      original._retried = true;
      try {
        await refreshSession();
        return http(original);
      } catch {
        /* fall through to the original error */
      }
    }
    return Promise.reject(toApiError(error));
  }
);

/** GET returning `data` only. */
export const get = (url, params) => http.get(url, { params }).then((r) => r.data.data);
/** GET returning `{ data, meta }` for paginated lists. */
export const getPage = (url, params) => http.get(url, { params }).then((r) => ({ data: r.data.data, meta: r.data.meta }));
export const post = (url, body) => http.post(url, body).then((r) => r.data.data);
export const patch = (url, body) => http.patch(url, body).then((r) => r.data.data);
export const put = (url, body) => http.put(url, body).then((r) => r.data.data);
export const del = (url) => http.delete(url).then((r) => r.data.data);

/** Downloads a file from an authenticated endpoint (PDF invoices, CSV exports). */
export async function download(url, params, filename) {
  const res = await http.get(url, { params, responseType: 'blob', timeout: 60_000 }).catch(async (err) => {
    // Error bodies arrive as blobs too: read the JSON message out of them.
    const blob = err.response?.data;
    if (blob instanceof Blob) {
      try {
        const body = JSON.parse(await blob.text());
        throw new ApiError({ status: err.response.status, ...body.error });
      } catch (e) {
        if (e instanceof ApiError) throw e;
      }
    }
    throw err instanceof ApiError ? err : new ApiError({ message: "The download didn't start. Please try again." });
  });
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
