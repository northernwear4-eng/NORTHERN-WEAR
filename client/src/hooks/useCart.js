import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { create } from 'zustand';
import { cartApi, qk } from '@/lib/endpoints';

/** The slide-in bag. Opening it never navigates away from the page. */
export const useCartDrawer = create((set) => ({
  open: false,
  highlight: null, // id of the line just added
  show: (highlight = null) => set({ open: true, highlight }),
  hide: () => set({ open: false }),
}));

const EMPTY = { items: [], itemCount: 0, subtotal: 0, depositPct: 50 };

export function useCart({ enabled = true } = {}) {
  return useQuery({ queryKey: qk.cart, queryFn: cartApi.get, staleTime: 30_000, enabled, placeholderData: EMPTY });
}

const totals = (items) => {
  const live = items.filter((i) => i.available !== false);
  return { itemCount: live.reduce((n, i) => n + i.qty, 0), subtotal: live.reduce((n, i) => n + i.unitPrice * i.qty, 0) };
};

/**
 * Optimistic edits: the bag changes instantly; if the server says no, it
 * snaps back and the toast says why.
 */
function useOptimisticCart(mutationFn, apply, { errorPrefix } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: async (vars) => {
      await qc.cancelQueries({ queryKey: qk.cart });
      const prev = qc.getQueryData(qk.cart);
      if (prev) {
        const items = apply(prev.items, vars);
        qc.setQueryData(qk.cart, { ...prev, items: items.map((i) => ({ ...i, lineTotal: i.unitPrice * i.qty })), ...totals(items) });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.cart, ctx.prev);
      toast.error(errorPrefix ? `${errorPrefix} ${err.message}` : err.message);
    },
    onSuccess: (cart) => qc.setQueryData(qk.cart, cart),
  });
}

export function useUpdateCartItem() {
  return useOptimisticCart(
    ({ id, ...body }) => cartApi.update(id, body),
    (items, { id, qty }) => items.map((i) => (i.id === id && qty ? { ...i, qty } : i)),
    { errorPrefix: 'We couldn’t update your bag.' }
  );
}

export function useRemoveCartItem() {
  const qc = useQueryClient();
  const add = useAddToCart({ silent: true });
  const m = useOptimisticCart((id) => cartApi.remove(id), (items, id) => items.filter((i) => i.id !== id));
  return {
    ...m,
    /** Removes with an "Undo" toast that puts the exact line back. */
    remove(item) {
      m.mutate(item.id, {
        onSuccess: (cart) => {
          qc.setQueryData(qk.cart, cart);
          toast(`${item.style?.name || 'Item'} removed`, {
            action: {
              label: 'Undo',
              onClick: () =>
                add.mutate({ style: item.style.id, fabric: item.fabric?.id, selections: item.selections, monogram: item.monogram || undefined, qty: item.qty, measurementProfile: item.measurementProfile?.id }),
            },
          });
        },
      });
    },
  };
}

/** Adds a configured garment and slides the bag in. */
export function useAddToCart({ silent = false } = {}) {
  const qc = useQueryClient();
  const show = useCartDrawer((s) => s.show);
  return useMutation({
    mutationFn: cartApi.add,
    onSuccess: ({ cart, addedId }) => {
      qc.setQueryData(qk.cart, cart);
      if (!silent) show(addedId);
    },
    onError: (err) => toast.error(err.message),
  });
}
