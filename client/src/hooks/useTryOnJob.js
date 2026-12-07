import { useEffect, useRef } from 'react';
import { API_ORIGIN } from '@/lib/api';
import { tryOnApi } from '@/lib/endpoints';

const TERMINAL = new Set(['succeeded', 'failed', 'expired']);
const SILENT_RETRY_AFTER = 45_000;
const SLOW_AFTER = 75_000;

/**
 * Follows a try-on job until it finishes: Server-Sent Events first, falling
 * back to polling (2 s, backing off to 10 s) if the stream can't be held open.
 * If nothing has arrived after 45 s it quietly reconnects once; after 75 s it
 * reports "slow" so the UI can say so, while it keeps listening.
 */
export function useTryOnJob(jobId, streamToken, { onUpdate, onSlow } = {}) {
  const handlers = useRef({ onUpdate, onSlow });
  handlers.current = { onUpdate, onSlow };

  useEffect(() => {
    if (!jobId) return undefined;
    let es = null;
    let pollTimer = null;
    let stopped = false;
    let delay = 2000;

    const handle = (job) => {
      if (stopped || !job) return;
      handlers.current.onUpdate?.(job);
      if (TERMINAL.has(job.status)) stop();
    };

    const poll = async () => {
      if (stopped) return;
      try {
        handle(await tryOnApi.job(jobId));
      } catch (err) {
        if (err.status === 404) return stop(); // deleted
      }
      if (stopped) return;
      pollTimer = setTimeout(poll, delay);
      delay = Math.min(Math.round(delay * 1.5), 10_000);
    };

    const openStream = () => {
      if (typeof EventSource === 'undefined') return poll();
      const qs = streamToken ? `?token=${encodeURIComponent(streamToken)}` : '';
      es = new EventSource(`${API_ORIGIN}/api/v1/tryon/jobs/${jobId}/stream${qs}`, { withCredentials: true });
      es.addEventListener('job', (e) => {
        try {
          handle(JSON.parse(e.data));
        } catch {
          /* ignore a malformed frame */
        }
      });
      es.onerror = () => {
        es?.close();
        es = null;
        if (!stopped && !pollTimer) poll();
      };
    };

    const retryTimer = setTimeout(() => {
      if (stopped) return;
      es?.close();
      clearTimeout(pollTimer);
      pollTimer = null;
      openStream();
    }, SILENT_RETRY_AFTER);
    const slowTimer = setTimeout(() => !stopped && handlers.current.onSlow?.(), SLOW_AFTER);

    function stop() {
      stopped = true;
      es?.close();
      clearTimeout(pollTimer);
      clearTimeout(retryTimer);
      clearTimeout(slowTimer);
    }

    openStream();
    return stop;
  }, [jobId, streamToken]);
}
