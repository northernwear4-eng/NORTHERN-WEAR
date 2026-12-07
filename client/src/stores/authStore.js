import { create } from 'zustand';

const HINT_KEY = 'nw-session';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('nw-auth') : null;

/** A non-sensitive flag telling us a refresh cookie probably exists (skips a pointless 401 for guests). */
export const hasSessionHint = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * Session state. The access token lives only in memory (never localStorage);
 * the refresh token is an httpOnly cookie the browser handles for us.
 * status: 'idle' → 'checking' → 'authenticated' | 'guest'
 */
export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: null,
  status: 'idle',

  setSession(user, accessToken, { broadcast = false } = {}) {
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* private mode */
    }
    set({ user, accessToken, status: 'authenticated' });
    if (broadcast) channel?.postMessage({ type: 'login' });
  },

  setUser(user) {
    set({ user: { ...get().user, ...user } });
  },

  setStatus(status) {
    set({ status });
  },

  clearSession({ broadcast = false } = {}) {
    try {
      localStorage.removeItem(HINT_KEY);
    } catch {
      /* private mode */
    }
    set({ user: null, accessToken: null, status: 'guest' });
    if (broadcast) channel?.postMessage({ type: 'logout' });
  },
}));

/** Keeps tabs in step: signing out in one tab signs out all of them. */
export function listenForAuthBroadcasts(onLogin) {
  if (!channel) return () => {};
  const handler = (e) => {
    if (e.data?.type === 'logout') useAuthStore.getState().clearSession();
    if (e.data?.type === 'login') onLogin?.();
  };
  channel.addEventListener('message', handler);
  return () => channel.removeEventListener('message', handler);
}
