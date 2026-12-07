import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { APPLICATION_STATUS_LABELS } from '@northwear/shared/constants';
import { firstName } from '@/lib/format';
import { adminCareersApi, qk } from '@/lib/endpoints';

const BOARDS = ['admin', 'careers', 'board'];

/**
 * Moves an applicant to a new stage. The card jumps straight away on every
 * board view; if the server says no, it slides back and the toast says why.
 */
export function useMoveApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ app, status, notify }) => adminCareersApi.move(app.id, { status, notify }),
    onMutate: async ({ app, status }) => {
      await qc.cancelQueries({ queryKey: BOARDS });
      const prev = qc.getQueriesData({ queryKey: BOARDS });
      const now = new Date().toISOString();
      qc.setQueriesData({ queryKey: BOARDS }, (rows) => rows?.map((r) => (r.id === app.id ? { ...r, status, movedAt: now, rank: Date.now() } : r)));
      return { prev };
    },
    onError: (err, { app }, ctx) => {
      ctx?.prev?.forEach(([key, data]) => qc.setQueryData(key, data));
      toast.error(`${app.name} stayed in ${APPLICATION_STATUS_LABELS[app.status]}`, { description: err.message });
    },
    onSuccess: (detail, { app, status, notify }) => {
      qc.setQueryData(qk.adminApplication(app.id), detail);
      const emailed = detail.history?.at(-1)?.emailed;
      toast.success(`${app.name} moved to ${APPLICATION_STATUS_LABELS[status]}`, {
        description: notify ? (emailed ? `${firstName(app.name)} has been emailed.` : 'No email for this stage.') : 'No email sent.',
      });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'careers', 'jobs'] });
      qc.invalidateQueries({ queryKey: qk.adminStats });
    },
  });
}
