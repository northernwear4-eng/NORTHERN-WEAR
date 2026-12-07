import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ORDER_STATUS_LABELS } from '@northwear/shared/constants';
import { adminCommerceApi, qk } from '@/lib/endpoints';

/**
 * Moves an order to a new stage. The card jumps straight away; if the
 * workshop rules say no (balance unpaid, no measurements yet), it slides
 * back and the toast says why.
 */
export function useMoveOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ order, status, note, notify = true }) => adminCommerceApi.setStatus(order.id, { status, note, notify }),
    onMutate: async ({ order, status }) => {
      await qc.cancelQueries({ queryKey: qk.adminBoard });
      const prev = qc.getQueryData(qk.adminBoard);
      qc.setQueryData(qk.adminBoard, (rows) => rows?.map((r) => (r.id === order.id ? { ...r, status, updatedAt: new Date().toISOString() } : r)));
      return { prev };
    },
    onError: (err, { order }, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.adminBoard, ctx.prev);
      toast.error(`${order.orderNo} stayed in ${ORDER_STATUS_LABELS[order.status]}`, { description: err.message });
    },
    onSuccess: (detail, { order, status, notify = true }) => {
      qc.setQueryData(qk.adminOrder(order.id), detail);
      toast.success(`${order.orderNo} moved to ${ORDER_STATUS_LABELS[status]}`, { description: notify ? `${order.customer?.split(' ')[0] || 'The customer'} has been told.` : 'Customer not notified.' });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders', 'list'] });
      qc.invalidateQueries({ queryKey: qk.adminCommerceStats });
    },
  });
}
