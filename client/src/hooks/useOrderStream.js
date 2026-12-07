import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { API_ORIGIN } from '@/lib/api';
import { qk } from '@/lib/endpoints';

/**
 * Live order tracking. Server-sent events push every Kanban move; if the
 * stream can't connect (some networks and proxies block it) we fall back to
 * polling, and we refetch whenever the tab comes back into view.
 * Returns 'live' | 'polling' | 'off'.
 */
export function useOrderStream(order, { onChange } = {}) {
  const qc = useQueryClient();
  const [mode, setMode] = useState('off');
  const cb = useRef(onChange);
  cb.current = onChange;
  const id = order?.id;
  const tokenRef = useRef(order?.streamToken);
  tokenRef.current = order?.streamToken || tokenRef.current;
  const hasToken = !!order?.streamToken;

  useEffect(() => {
    if (!id || !hasToken) return undefined;
    let es;
    let poll;
    let failures = 0;
    const key = qk.order(id);

    const startPolling = () => {
      setMode('polling');
      clearInterval(poll);
      poll = setInterval(() => qc.invalidateQueries({ queryKey: key }), 20_000);
    };
    const connect = () => {
      if (typeof EventSource === 'undefined') return startPolling();
      es = new EventSource(`${API_ORIGIN}/api/v1/orders/${id}/stream?token=${encodeURIComponent(tokenRef.current)}`, { withCredentials: true });
      es.onopen = () => {
        failures = 0;
        clearInterval(poll);
        setMode('live');
      };
      es.addEventListener('order', (e) => {
        const next = JSON.parse(e.data);
        const prev = qc.getQueryData(key);
        qc.setQueryData(key, (old) => (old ? { ...old, ...next } : old));
        if (prev && prev.status !== next.status) cb.current?.(next, prev);
      });
      es.onerror = () => {
        failures += 1;
        if (failures >= 3) {
          es.close();
          startPolling();
        }
      };
    };
    connect();

    const onVisible = () => document.visibilityState === 'visible' && qc.invalidateQueries({ queryKey: key });
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      es?.close();
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      setMode('off');
    };
  }, [id, hasToken, qc]);

  return mode;
}
