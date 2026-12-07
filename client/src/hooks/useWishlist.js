import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { wishlistApi, qk } from '@/lib/endpoints';
import { useAuthStore } from '@/stores/authStore';

/* Guests: a small list of style ids on this device, merged into the account on sign-in. */
const KEY = 'nw-wishlist';
const listeners = new Set();
const NONE = [];
const readGuest = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};
let guestCache = readGuest();
const writeGuest = (ids) => {
  guestCache = ids;
  localStorage.setItem(KEY, JSON.stringify(ids));
  listeners.forEach((l) => l());
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const takeGuestWishlist = () => {
  const ids = readGuest();
  if (ids.length) writeGuest([]);
  return ids;
};

export function useWishlist() {
  const authed = useAuthStore((s) => s.status === 'authenticated');
  const qc = useQueryClient();
  // The HTML is built without this device's list; hearts fill in right after it goes live.
  const guestIds = useSyncExternalStore(subscribe, () => guestCache, () => NONE);
  const query = useQuery({ queryKey: qk.wishlist, queryFn: wishlistApi.get, enabled: authed, staleTime: 60_000 });
  const serverIds = query.data?.ids;
  const ids = useMemo(() => (authed ? serverIds || [] : guestIds), [authed, serverIds, guestIds]);

  const toggle = useMutation({
    mutationFn: ({ id, on }) => (on ? wishlistApi.add(id) : wishlistApi.remove(id)),
    onMutate: async ({ id, on }) => {
      await qc.cancelQueries({ queryKey: qk.wishlist });
      const prev = qc.getQueryData(qk.wishlist);
      const base = prev || { ids: [], items: [] };
      qc.setQueryData(qk.wishlist, {
        ...base,
        ids: on ? [id, ...base.ids.filter((x) => x !== id)] : base.ids.filter((x) => x !== id),
        items: on ? base.items : base.items.filter((s) => s.id !== id),
      });
      return { prev };
    },
    onError: (err, _v, ctx) => {
      qc.setQueryData(qk.wishlist, ctx?.prev);
      toast.error(err.message);
    },
    onSuccess: (data) => qc.setQueryData(qk.wishlist, data),
  });

  const has = useCallback((id) => ids.includes(id), [ids]);
  const set = useCallback(
    (id, on) => {
      if (authed) return toggle.mutate({ id, on });
      writeGuest(on ? [id, ...guestCache.filter((x) => x !== id)] : guestCache.filter((x) => x !== id));
    },
    [authed, toggle]
  );
  return { ids, has, set, items: query.data?.items, isLoading: authed && query.isLoading, authed };
}
