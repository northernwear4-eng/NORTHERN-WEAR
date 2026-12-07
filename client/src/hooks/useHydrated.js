import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * False while React is attaching to prerendered HTML (and on the server), true from
 * then on. Anything that depends on this browser (saved theme, the clock, storage)
 * renders its neutral form first, so the first render matches the HTML exactly, then
 * React re-renders it with the real value straight after.
 * Pages rendered in the browser from scratch get true immediately.
 */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
