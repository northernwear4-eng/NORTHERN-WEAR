import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight, Clock, Palette, ShoppingBag, Undo2 } from 'lucide-react';
import { STYLE_REQUEST_STATUS_LABELS, WEARER_LABELS } from '@northwear/shared/constants';
import { qk, styleRequestsApi } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { imageUrl } from '@/lib/media';
import { formatDate, formatNaira, formatNairaRange } from '@/lib/format';
import { useAddToCart } from '@/hooks/useCart';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import shop from './shop.module.scss';
import s from './yourStyles.module.scss';

const TONE = { new: 'gold', quoted: 'success', ordered: 'outline', declined: 'outline', cancelled: 'outline' };

/** One design the customer sent, and what happens next with it. */
function RequestCard({ r }) {
  const qc = useQueryClient();
  const add = useAddToCart();
  const withdraw = useMutation({
    mutationFn: () => styleRequestsApi.cancel(r.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.myStyleRequests });
      qc.invalidateQueries({ queryKey: qk.cart });
      toast.success('Design withdrawn');
    },
    onError: (err) => toast.error(err.message),
  });
  const open = r.status === 'new' || r.status === 'quoted';
  const photo = r.photos[0];

  return (
    <li className={s.card}>
      <div className={s.art}>
        {photo ? <img src={assetUrl(imageUrl(photo.url, { w: 320, h: 400 }))} alt="The style you sent us" loading="lazy" /> : <FabricSwatch fabric={r.fabric} size="100%" className={s.artSwatch} />}
        {r.photos.length > 1 && <span className={s.more}>+{r.photos.length - 1}</span>}
      </div>

      <div className={s.body}>
        <div className={s.top}>
          <h2 className={s.name}>
            {r.garment} in {r.fabric?.name || 'your fabric'}
          </h2>
          <Badge tone={TONE[r.status]} size="sm">
            {STYLE_REQUEST_STATUS_LABELS[r.status]}
          </Badge>
        </div>
        <p className={s.meta}>
          {r.fabric && <FabricSwatch fabric={r.fabric} size={14} />} For {WEARER_LABELS[r.gender]?.toLowerCase()} · sent {formatDate(r.createdAt, { day: 'numeric', month: 'short' })}
        </p>
        <p className={s.description}>{r.description}</p>
      </div>

      {/* What happens next: beside the photo on wide screens, full width on phones. */}
      <div className={s.next}>
        {r.status === 'new' && (
          <p className={s.waiting}>
            <Clock size={15} aria-hidden="true" /> Our tailors are pricing it{r.estimate ? ` (likely ${formatNairaRange(r.estimate)})` : ''}. We’ll email you, usually within a working day.
          </p>
        )}

        {r.status === 'quoted' && r.quote && (
          <div className={s.quote}>
            <p className={s.price}>{formatNaira(r.quote.price)}</p>
            <p className={s.quoteMeta}>Fabric and making included · ready about {r.quote.turnaroundDays} days after we have your measurements</p>
            {r.quote.message && (
              <p className={s.note}>
                <em>From your tailor:</em> {r.quote.message}
              </p>
            )}
          </div>
        )}

        {r.status === 'declined' && r.declineMessage && (
          <p className={s.note}>
            <em>From your tailor:</em> {r.declineMessage}
          </p>
        )}

        {r.status === 'ordered' && r.order && (
          <PrefetchLink to={`/account/orders/${r.order.id}`} className={s.orderLink}>
            Order {r.order.orderNo} <ArrowRight size={14} aria-hidden="true" />
          </PrefetchLink>
        )}

        {open && (
          <div className={s.actions}>
            {r.status === 'quoted' && (
              <Button iconLeft={<ShoppingBag size={16} />} loading={add.isPending} onClick={() => add.mutate({ style: r.styleId, fabric: r.fabric?.id, qty: 1 })}>
                Add to bag
              </Button>
            )}
            <Button variant="ghost" iconLeft={<Undo2 size={16} />} loading={withdraw.isPending} onClick={() => window.confirm('Withdraw this design? You can always send it again.') && withdraw.mutate()}>
              Withdraw
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

/** The designs a customer has sent us to be sewn, with their prices once we've set them. */
export default function YourStylesPage() {
  const { data: requests = [], isLoading } = useQuery({ queryKey: qk.myStyleRequests, queryFn: styleRequestsApi.mine });

  return (
    <>
      <Seo title="Your own styles" noindex />
      <header className={shop.head}>
        <div>
          <p className={shop.eyebrow}>Your own styles</p>
          <h1 className={shop.title}>Designs you’ve sent us</h1>
          <p className={shop.intro}>Send us a photo of any style and we’ll sew it in one of our fabrics. Once our tailors have priced it, add it to your bag here and check out as usual.</p>
        </div>
        <Button to="/fabrics" variant="secondary" iconLeft={<Palette size={16} />}>
          Send another design
        </Button>
      </header>
      {isLoading ? (
        <ul className={s.list}>
          {[0, 1].map((i) => (
            <li key={i}>
              <Skeleton height={220} radius={12} />
            </li>
          ))}
        </ul>
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<Palette />}
          title="No designs yet"
          description="Pick a fabric you love, then choose “Your own style” and send us a photo of what you’d like made."
          action={<Button to="/fabrics">Browse fabrics</Button>}
        />
      ) : (
        <ul className={s.list}>
          {requests.map((r) => (
            <RequestCard key={r.id} r={r} />
          ))}
        </ul>
      )}
    </>
  );
}
