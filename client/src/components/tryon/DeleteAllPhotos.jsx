import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { tryOnApi, qk } from '@/lib/endpoints';
import { useTryOn } from '@/stores/tryOnStore';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

/** "Delete all my try-on photos", with a confirmation. Immediate and irreversible. */
export function DeleteAllPhotos({ variant = 'destructive' }) {
  const [confirm, setConfirm] = useState(false);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: tryOnApi.deleteAll,
    onSuccess: (res) => {
      useTryOn.getState().reset();
      queryClient.invalidateQueries({ queryKey: ['tryon'] });
      queryClient.invalidateQueries({ queryKey: qk.me });
      toast.success(res.deletedJobs ? `Deleted. ${res.deletedJobs} try-on${res.deletedJobs === 1 ? '' : 's'} and every photo are gone.` : 'Done. No try-on photos are stored.');
      setConfirm(false);
    },
    onError: (err) => toast.error(err.message),
  });
  return (
    <>
      <Button variant={variant} iconLeft={<Trash2 size={16} />} onClick={() => setConfirm(true)}>
        Delete all my try-on photos
      </Button>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Delete every try-on photo?"
        description="Your uploaded photos, your saved photo and every try-on result will be deleted now. This can't be undone."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Keep them
            </Button>
            <Button variant="destructive" loading={mutation.isPending} onClick={() => mutation.mutate()}>
              Delete everything
            </Button>
          </>
        }
      />
    </>
  );
}
