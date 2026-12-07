import { useCallback, useEffect, useRef, useState } from 'react';
import { draftsApi } from '@/lib/endpoints';
import { useAuthStore } from '@/stores/authStore';

const PREFIX = 'nw-draft:';

const readLocal = (key) => {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const writeLocal = (key, payload) => {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(payload));
  } catch {
    /* private mode or full storage: autosave is best-effort */
  }
};

/**
 * Autosave for multi-step flows held in plain state (configurator, measurement
 * wizard, checkout, booking). Always saved to this device; for signed-in
 * customers also to the server, so they can pick up on another phone.
 *
 *   const draft = usePersistentDraft('configurator:kano-babban-riga');
 *   draft.ready  → the saved copy (if any) has been looked up
 *   draft.saved  → { data, savedAt } or null: offer "Resume where you left off"
 *   draft.save(data) (debounced) · draft.clear() · draft.dismiss()
 */
export function usePersistentDraft(key, { delay = 800, serverDelay = 2500, enabled = true } = {}) {
  const authed = useAuthStore((s) => s.status === 'authenticated');
  const [saved, setSaved] = useState(() => (enabled ? readLocal(key) : null));
  const [ready, setReady] = useState(!authed || !enabled);
  const [savedAt, setSavedAt] = useState(null);
  const localTimer = useRef();
  const serverTimer = useRef();
  const latest = useRef(null);
  const cleared = useRef(false);

  // Signed in: the server copy wins if it is newer than this device's.
  useEffect(() => {
    if (!enabled) return undefined;
    cleared.current = false;
    const local = readLocal(key);
    setSaved(local);
    if (!authed) {
      setReady(true);
      return undefined;
    }
    let live = true;
    setReady(false);
    draftsApi
      .get(key)
      .then((remote) => {
        if (!live) return;
        const remoteAt = remote?.savedAt ? new Date(remote.savedAt).getTime() : 0;
        if (remote?.data && remoteAt > (local?.savedAt || 0)) setSaved({ data: remote.data, savedAt: remoteAt });
      })
      .catch(() => {})
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [key, authed, enabled]);

  const flushServer = useCallback(() => {
    clearTimeout(serverTimer.current);
    if (!authed || !latest.current || cleared.current) return;
    draftsApi.save(key, latest.current).catch(() => {});
  }, [authed, key]);

  const save = useCallback(
    (data) => {
      if (!enabled) return;
      cleared.current = false;
      latest.current = data;
      clearTimeout(localTimer.current);
      localTimer.current = setTimeout(() => {
        const at = Date.now();
        writeLocal(key, { data, savedAt: at });
        setSavedAt(at);
      }, delay);
      if (authed) {
        clearTimeout(serverTimer.current);
        serverTimer.current = setTimeout(flushServer, serverDelay);
      }
    },
    [enabled, key, delay, authed, serverDelay, flushServer]
  );

  const clear = useCallback(() => {
    cleared.current = true;
    clearTimeout(localTimer.current);
    clearTimeout(serverTimer.current);
    latest.current = null;
    localStorage.removeItem(PREFIX + key);
    setSaved(null);
    setSavedAt(null);
    if (useAuthStore.getState().status === 'authenticated') draftsApi.remove(key).catch(() => {});
  }, [key]);

  // Don't lose the last few keystrokes when the tab closes or the route changes.
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flushServer();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      clearTimeout(localTimer.current);
      if (latest.current && !cleared.current) {
        writeLocal(key, { data: latest.current, savedAt: Date.now() });
        flushServer();
      }
    };
  }, [key, flushServer]);

  return { ready, saved, savedAt, save, clear, dismiss: () => setSaved(null) };
}
