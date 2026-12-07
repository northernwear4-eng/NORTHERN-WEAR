import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { reviewsApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import s from './StyleReviews.module.scss';

const Stars = ({ n, size = 15 }) => (
  <span className={s.stars} role="img" aria-label={`${n} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={size} aria-hidden="true" fill={i <= Math.round(n) ? 'currentColor' : 'none'} className={i <= Math.round(n) ? s.on : undefined} />
    ))}
  </span>
);

/** Reviews from customers who have worn it. Only shows once there is at least one. */
export function StyleReviews({ slug }) {
  const [limit, setLimit] = useState(6);
  const [photo, setPhoto] = useState(null);
  const params = { limit };
  const { data, isPlaceholderData } = useQuery({ queryKey: qk.styleReviews(slug, params), queryFn: () => reviewsApi.forStyle(slug, params), placeholderData: keepPreviousData, staleTime: 5 * 60_000 });
  const summary = data?.data?.summary;
  const items = data?.data?.items || [];
  if (!summary?.count) return null;

  return (
    <section className={s.wrap} aria-labelledby="reviews-title">
      <div className={s.summary}>
        <h2 id="reviews-title" className={s.title}>
          What customers say
        </h2>
        <p className={s.avg}>
          <strong>{summary.average.toFixed(1)}</strong>
          <span>
            <Stars n={summary.average} size={18} />
            <small>
              {summary.count} {summary.count === 1 ? 'review' : 'reviews'} from people who wore it
            </small>
          </span>
        </p>
        <ul className={s.dist}>
          {[5, 4, 3, 2, 1].map((r) => {
            const n = summary.distribution[r] || 0;
            return (
              <li key={r}>
                <span>{r} star</span>
                <span className={s.track} aria-hidden="true">
                  <span style={{ width: `${(n / summary.count) * 100}%` }} />
                </span>
                <span className={s.count}>{n}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <ul className={s.list}>
        {items.map((r) => (
          <li key={r.id} className={s.review}>
            <Stars n={r.rating} />
            {r.text && <p className={s.text}>{r.text}</p>}
            {r.images.length > 0 && (
              <div className={s.photos}>
                {r.images.map((src) => (
                  <button key={src} type="button" onClick={() => setPhoto(src)} aria-label={`Photo from ${r.author}`}>
                    <img src={assetUrl(src)} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
            <p className={s.by}>
              {r.author} · {formatDate(r.createdAt, { month: 'long', year: 'numeric' })}
            </p>
          </li>
        ))}
      </ul>
      {data?.meta?.total > items.length && (
        <Button variant="secondary" loading={isPlaceholderData} onClick={() => setLimit((l) => l + 6)}>
          More reviews
        </Button>
      )}
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Customer photo" size="lg">
        {photo && <img src={assetUrl(photo)} alt="A customer wearing this style" className={s.large} />}
      </Modal>
    </section>
  );
}
