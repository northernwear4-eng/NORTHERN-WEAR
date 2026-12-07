import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Sparkles, Ticket, Trash2 } from 'lucide-react';
import { tryOnApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useTryOn } from '@/stores/tryOnStore';
import { Seo } from '@/components/layout/Seo';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { DeleteAllPhotos } from '@/components/tryon/DeleteAllPhotos';
import { CreditPacks, CreditsArrival, useCreditPacks } from '@/components/tryon/CreditPacks';
import { Modal } from '@/components/ui/Modal';
import s from './account.module.scss';
import t from './tryons.module.scss';

export default function TryOnsPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: qk.tryOnJobs({ page: 1 }), queryFn: () => tryOnApi.mine({ limit: 48 }) });
  const jobs = data?.data || [];
  const packs = useCreditPacks();
  const [buying, setBuying] = useState(false);

  // Arriving from the "your try-on is ready" email: open that look.
  useEffect(() => {
    const id = params.get('job');
    if (!id) return;
    tryOnApi
      .job(id)
      .then((job) => useTryOn.getState().openJob(job, job.streamToken))
      .catch(() => toast.error("That try-on isn't available any more."))
      .finally(() => setParams({}, { replace: true }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = useMutation({
    mutationFn: (id) => tryOnApi.remove(id),
    onMutate: async (id) => {
      const key = qk.tryOnJobs({ page: 1 });
      const prev = queryClient.getQueryData(key);
      queryClient.setQueryData(key, (d) => d && { ...d, data: d.data.filter((j) => j.id !== id) });
      return { prev, key };
    },
    onError: (err, _id, ctx) => {
      queryClient.setQueryData(ctx.key, ctx.prev);
      toast.error(err.message);
    },
    onSuccess: (_d, id) => {
      if (useTryOn.getState().jobId === id) useTryOn.getState().newLook();
      toast.success('Try-on deleted.');
    },
  });

  return (
    <>
      <Seo title="My try-ons" noindex />
      <div className={t.head}>
        <div>
          <p className={t.eyebrow}>Try-On Studio</p>
          <h1 className={t.title}>My try-ons</h1>
          <p className={s.muted}>Every look you've tried. Photos are private and deleted automatically after 30 days.</p>
        </div>
        <Button iconLeft={<Sparkles size={16} />} onClick={() => useTryOn.getState().openStudio()}>
          New try-on
        </Button>
      </div>

      <CreditsArrival />
      {packs.data && (packs.data.enabled || packs.data.balance > 0) && (
        <div className={t.credits}>
          <Ticket size={20} aria-hidden="true" />
          <p>
            {packs.data.balance > 0 ? (
              <>
                <strong>{packs.data.balance} bought try-on{packs.data.balance === 1 ? '' : 's'}</strong> to use after your free daily ones. They never expire.
              </>
            ) : (
              'Used your free try-ons for the day? Packs of extra try-ons never expire.'
            )}
          </p>
          {packs.data.enabled && (
            <Button size="sm" variant="secondary" onClick={() => setBuying(true)}>
              Buy try-ons
            </Button>
          )}
        </div>
      )}
      <Modal open={buying} onClose={() => setBuying(false)} title="Buy try-ons" size="sm">
        <CreditPacks onPaid={() => setBuying(false)} />
      </Modal>

      {isLoading ? (
        <ul className={t.grid}>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <Skeleton height={260} radius={12} />
            </li>
          ))}
        </ul>
      ) : jobs.length === 0 ? (
        <EmptyState
          icon={<Sparkles />}
          title="No try-ons yet"
          description="Upload one full-length photo and see yourself in any style in seconds."
          action={<Button onClick={() => useTryOn.getState().openStudio()}>Try something on</Button>}
        />
      ) : (
        <>
          <ul className={t.grid}>
            {jobs.map((job) => (
              <li key={job.id} className={t.item}>
                <button type="button" className={t.open} onClick={() => useTryOn.getState().openJob(job)} aria-label={`Open your ${job.style?.name} try-on`}>
                  {job.resultImageUrl ? (
                    <img src={assetUrl(job.resultImageUrl)} alt="" loading="lazy" />
                  ) : (
                    <span className={t.pending}>{job.status === 'succeeded' ? 'Photo deleted' : 'Still creating…'}</span>
                  )}
                </button>
                <div className={t.meta}>
                  <div>
                    <p className={t.name}>{job.style?.name}</p>
                    <p className={t.date}>
                      {formatDate(job.createdAt)}
                      {job.fabric ? ` · ${job.fabric.name}` : ''}
                      {job.convertedToCart ? ' · in your bag' : ''}
                    </p>
                  </div>
                  <button type="button" className={t.delete} aria-label={`Delete the ${job.style?.name} try-on`} onClick={() => remove.mutate(job.id)}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className={t.privacy}>
            <p className={s.muted}>Want them gone now? This deletes every photo and result straight away.</p>
            <DeleteAllPhotos variant="secondary" />
          </div>
        </>
      )}
    </>
  );
}
