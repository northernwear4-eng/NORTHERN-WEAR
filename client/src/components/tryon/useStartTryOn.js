import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { tryOnApi, qk } from '@/lib/endpoints';
import { useTryOn } from '@/stores/tryOnStore';
import { useAuthStore } from '@/stores/authStore';

/** Creates a try-on job from the studio's current photo and a garment. */
export function useStartTryOn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ styleId, fabricId, selections }) => {
      const st = useTryOn.getState();
      const user = useAuthStore.getState().user;
      if (!st.photo?.publicId) throw Object.assign(new Error('Add a photo first.'), { code: 'NO_PHOTO' });
      return tryOnApi.create({
        personImage: { publicId: st.photo.publicId, ...(st.photo.hash ? { hash: st.photo.hash } : {}) },
        styleId,
        fabricId: fabricId || null,
        ...(selections ? { selections } : {}),
        ...(st.consent ? { consent: true } : {}),
        ...(user && st.savePhoto && st.photo.source === 'upload' ? { savePhoto: true } : {}),
      });
    },
    onSuccess: ({ job }) => {
      useTryOn.getState().startJob(job, job.streamToken);
      queryClient.invalidateQueries({ queryKey: qk.tryOnQuota });
      queryClient.invalidateQueries({ queryKey: ['tryon', 'jobs'] });
      queryClient.invalidateQueries({ queryKey: qk.tryOnPhoto });
    },
    onError: (err) => {
      const st = useTryOn.getState();
      if (err.code === 'QUOTA_EXCEEDED') {
        queryClient.invalidateQueries({ queryKey: qk.tryOnQuota });
        st.setProblem({ code: 'QUOTA', message: err.message });
      } else if (err.code === 'CONSENT_REQUIRED') {
        st.setConsent(false);
        st.setStep('photo');
        st.setProblem({ code: 'CONSENT_REQUIRED', message: err.message });
      } else if (err.code === 'NO_PHOTO' || err.fields?.personImage || err.status === 403) {
        st.setPhoto(null);
        st.setStep('photo');
        st.setProblem({ code: 'PHOTO_EXPIRED', message: err.code === 'NO_PHOTO' ? err.message : 'Please add your photo again.' });
      } else {
        toast.error(err.message);
      }
    },
  });
}
