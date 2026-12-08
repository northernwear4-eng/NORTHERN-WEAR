import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { create } from 'zustand';
import { lineTotalOf } from '@northwear/shared/pricing';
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
  return useQuery({
    queryKey: qk.cart,
    queryFn: cartApi.get,
    staleTime: 30_000,
    enabled,
    placeholderData: EMPTY,
  });
}

/** Matches the server: a 6-yard length of cloth counts as one thing in the bag, not six. */
export const bagCount = (line) =>
  line.kind === 'product' && line.product?.unit === 'yard' ? 1 : line.qty;

const totals = (items) => {
  const live = items.filter((i) => i.available !== false);
  return {
    itemCount: live.reduce((n, i) => n + bagCount(i), 0),
    subtotal: live.reduce((n, i) => n + lineTotalOf(i), 0),
  };
};

/** The name a bag line goes by in toasts and labels. */
export const lineName = (item) => item.product?.name || item.style?.name || 'Item';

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
        qc.setQueryData(qk.cart, {
          ...prev,
          items: items.map((i) => ({ ...i, lineTotal: lineTotalOf(i) })),
          ...totals(items),
        });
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
  const addProduct = useAddProductToCart({ silent: true });
  const m = useOptimisticCart(
    (id) => cartApi.remove(id),
    (items, id) => items.filter((i) => i.id !== id)
  );
  return {
    ...m,
    /** Removes with an "Undo" toast that puts the exact line back. */
    remove(item) {
      m.mutate(item.id, {
        onSuccess: (cart) => {
          qc.setQueryData(qk.cart, cart);
          toast(`${lineName(item)} removed`, {
            action: {
              label: 'Undo',
              onClick: () =>
                item.kind === 'product'
                  ? addProduct.mutate({
                      product: item.product.id,
                      variant: item.variant?.id,
                      qty: item.qty,
                    })
                  : add.mutate({
                      style: item.style.id,
                      fabric: item.fabric?.id,
                      selections: item.selections,
                      monogram: item.monogram || undefined,
                      qty: item.qty,
                      measurementProfile: item.measurementProfile?.id,
                    }),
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

/** Adds a Market product ({ product, variant?, qty }) and slides the bag in. */
export function useAddProductToCart({ silent = false } = {}) {
  const qc = useQueryClient();
  const show = useCartDrawer((s) => s.show);
  return useMutation({
    mutationFn: cartApi.addProduct,
    onSuccess: ({ cart, addedId }) => {
      qc.setQueryData(qk.cart, cart);
      if (!silent) show(addedId);
    },
    // The product page shows field errors ("Only 3 left") beside the button; anything else gets a toast.
    onError: (err) => (silent || !err.fields) && toast.error(err.message),
  });
}
