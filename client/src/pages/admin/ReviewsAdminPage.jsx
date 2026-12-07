import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, EyeOff, Star, Trash2 } from 'lucide-react';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Skeleton, Tabs } from '@/components/ui';
import s from './commerce.module.scss';

/** Optimistically drop a review from every cached list; restore on failure. */
function useReviewAction(fn, success) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onMutate: async (r) => {
      await qc.cancelQueries({ queryKey: ['admin', 'reviews'] });
      const snaps = qc.getQueriesData({ queryKey: ['admin', 'reviews'] });
      snaps.forEach(([key, d]) => d && qc.setQueryData(key, { ...d, data: d.data.filter((x) => x.id !== r.id) }));
      return { snaps };
    },
    onError: (e, _r, ctx) => {
      ctx?.snaps.forEach(([key, d]) => qc.setQueryData(key, d));
      toast.error(e.message);
    },
    onSuccess: (_d, r) => toast.success(success(r)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'reviews'] });
      qc.invalidateQueries({ queryKey: qk.adminCommerceStats });
      qc.invalidateQueries({ queryKey: ['public', 'reviews'] });
    },
  });
}

function ReviewList({ approved }) {
  const query = { approved, limit: 30 };
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminReviews(query), queryFn: () => adminCommerceApi.reviews(query), placeholderData: keepPreviousData });
  const moderate = useReviewAction((r) => adminCommerceApi.moderateReview(r.id, !r.approved), (r) => (r.approved ? 'Hidden from the style page' : 'Published on the style page'));
  const remove = useReviewAction((r) => adminCommerceApi.removeReview(r.id), () => 'Review deleted');

  if (isLoading) return <Skeleton height={200} radius={12} />;
  if (isError) return <EmptyState compact title="Couldn’t load reviews" action={<Button onClick={() => refetch()}>Try again</Button>} />;
  const list = data?.data || [];
  if (!list.length) return <EmptyState compact icon={<Star />} title={approved === 'false' ? 'Nothing waiting' : 'No reviews here yet'} description={approved === 'false' ? 'New reviews from customers land here for a quick read before they go live.' : undefined} />;

  return (
    <ul className={s.reviews}>
      {list.map((r) => (
        <li key={r.id} className={s.review}>
          <div className={s.reviewHead}>
            <div>
              <span className={s.stars} role="img" aria-label={`${r.rating} out of 5`}>
                {'★'.repeat(r.rating)}
                <span>{'★'.repeat(5 - r.rating)}</span>
              </span>
              <p className={s.strong}>
                {r.customer?.name} <span className={s.mutedSmall}>on {r.style ? <PrefetchLink to={`/styles/${r.style.slug}`}>{r.style.name}</PrefetchLink> : 'a retired style'}</span>
              </p>
              <p className={s.mutedSmall}>
                {formatDate(r.createdAt)}
                {r.order && (
                  <>
                    {' · '}
                    <PrefetchLink to={`/admin/orders/${r.order.id}`}>{r.order.orderNo}</PrefetchLink>
                  </>
                )}
              </p>
            </div>
            {r.approved ? <Badge tone="success">Live</Badge> : <Badge tone="gold">Waiting</Badge>}
          </div>
          {r.text ? <p className={s.reviewText}>{r.text}</p> : <p className={s.mutedSmall}>No written review, just the rating.</p>}
          {r.images.length > 0 && (
            <div className={s.reviewPhotos}>
              {r.images.map((src) => (
                <a key={src} href={assetUrl(src)} target="_blank" rel="noreferrer">
                  <img src={assetUrl(src)} alt="Customer photo" loading="lazy" />
                </a>
              ))}
            </div>
          )}
          <div className={s.rowActions}>
            <Button size="sm" variant={r.approved ? 'secondary' : 'primary'} iconLeft={r.approved ? <EyeOff size={15} /> : <Check size={15} />} onClick={() => moderate.mutate(r)}>
              {r.approved ? 'Hide' : 'Publish'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              iconLeft={<Trash2 size={15} />}
              onClick={() => {
                if (window.confirm('Delete this review for good? The customer won’t be able to review this order again.')) remove.mutate(r);
              }}
            >
              Delete
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function ReviewsAdminPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'false';
  return (
    <div className={s.page} style={{ maxWidth: 860 }}>
      <Seo title="Reviews" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Commerce</p>
          <h1 className={s.title}>Reviews</h1>
          <p className={s.muted}>Customers review after delivery. Nothing appears on the site until someone here publishes it.</p>
        </div>
      </header>
      <Tabs
        value={tab}
        onChange={(id) => setParams(id === 'false' ? {} : { tab: id }, { replace: true })}
        items={[
          { id: 'false', label: 'Waiting', content: <ReviewList approved="false" /> },
          { id: 'true', label: 'Published', content: <ReviewList approved="true" /> },
        ]}
      />
    </div>
  );
}
