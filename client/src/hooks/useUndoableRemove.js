import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

const UNDO_MS = 5000;

/**
 * Remove an item from a cached list straight away, with an "Undo" toast.
 * The server call is only made once the undo window closes, so undo is
 * instant and never needs a second request. It still runs if the person
 * navigates away (timers live outside the component).
 *
 *   const remove = useUndoableRemove({ queryKey, filter: (list, id) => ..., request: (id) => api.remove(id), message })
 *   remove(item.id, 'Design deleted')
 */
export function useUndoableRemove({ queryKey, filter, request, onDone }) {
  const qc = useQueryClient();
  return useCallback(
    (id, message = 'Deleted') => {
      const prev = qc.getQueryData(queryKey);
      qc.setQueryData(queryKey, (d) => (d ? filter(d, id) : d));
      let undone = false;
      const restore = () => qc.setQueryData(queryKey, prev);
      const timer = setTimeout(async () => {
        if (undone) return;
        try {
          await request(id);
          onDone?.(id);
        } catch (err) {
          restore();
          toast.error(err.message || 'That didn’t work. Please try again.');
        } finally {
          qc.invalidateQueries({ queryKey });
        }
      }, UNDO_MS);
      toast(message, {
        duration: UNDO_MS,
        action: {
          label: 'Undo',
          onClick: () => {
            undone = true;
            clearTimeout(timer);
            restore();
          },
        },
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc, JSON.stringify(queryKey)]
  );
}
