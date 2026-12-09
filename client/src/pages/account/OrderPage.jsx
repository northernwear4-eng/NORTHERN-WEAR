import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CalendarPlus,
  Camera,
  Download,
  MapPin,
  PackageCheck,
  Ruler,
  Scissors,
  Star,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { APPOINTMENT_TYPE_LABELS, statusLabel, unitLabel } from '@northwear/shared/constants';
import { isTailored } from '@northwear/shared/pricing';
import { measurementsApi, ordersApi, reviewsApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { downloadIcs } from '@/lib/ics';
import { assetUrl } from '@/lib/api';
import { uploadFile } from '@/lib/upload';
import { useOrderStream } from '@/hooks/useOrderStream';
import { useSite } from '@/hooks/useSite';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Img, Skeleton, Textarea } from '@/components/ui';
import { OrderTimeline, StageProgress, StatusBadge } from '@/components/orders/OrderTimeline';
import { MeasurementChoice } from '@/components/measure/MeasurementChoice';
import { formatSlot } from '@/components/booking/SlotPicker';
import { usePayment } from '@/components/commerce/usePayment';
import s from './order.module.scss';

const ATTACHABLE = ['awaiting_measurements', 'received', 'confirmed'];
const isProduct = (i) => i.kind === 'product';
/** What the workshop is making: a style, or a style sewn from Market cloth. */
const garmentName = (i) => (i.sewing ? i.sewing.styleName : i.styleName);

function MeasureNote({ i }) {
  return (
    <p className={s.itemMeta}>
      <Ruler size={12} aria-hidden="true" />{' '}
      {i.measurements
        ? i.measurements.label
        : i.measurementMode === 'visit'
          ? 'Measured at your visit'
          : 'Measurements to come'}
    </p>
  );
}

/** One line of the order: a made-to-measure garment, or something from the Market. */
function OrderItem({ i }) {
  if (isProduct(i)) {
    const perUnit = i.unit && i.unit !== 'piece';
    return (
      <li className={s.item}>
        <div className={s.itemImg}>
          <Img src={i.image || undefined} alt="" ratio={4 / 5} sizes="64px" />
        </div>
        <div className={s.itemBody}>
          <p className={s.itemName}>
            {i.productSlug ? (
              <PrefetchLink to={`/market/${i.productSlug}`}>{i.name}</PrefetchLink>
            ) : (
              i.name
            )}
            {!perUnit && i.qty > 1 && ` × ${i.qty}`}
          </p>
          <p className={s.itemMeta}>
            {[
              i.variantLabel,
              perUnit && `${i.qty} ${unitLabel(i.unit, i.qty)} at ${formatNaira(i.unitPrice)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {i.sewing ? (
            <>
              <p className={s.itemMeta}>
                <Scissors size={12} aria-hidden="true" /> Sewn into {i.sewing.styleName} ·{' '}
                {formatNaira(i.sewing.price)} sewing
              </p>
              {i.sewing.notes && <p className={s.itemMeta}>“{i.sewing.notes}”</p>}
              <MeasureNote i={i} />
            </>
          ) : (
            <p className={s.itemMeta}>
              <Store size={12} aria-hidden="true" /> From the Market · ready-made
            </p>
          )}
        </div>
        <p className={s.itemPrice}>{formatNaira(i.lineTotal)}</p>
      </li>
    );
  }
  return (
    <li className={s.item}>
      <div className={s.itemImg}>
        <Img
          src={i.tryOnImageUrl ? assetUrl(i.tryOnImageUrl) : i.styleImage || undefined}
          alt=""
          ratio={4 / 5}
          sizes="64px"
        />
      </div>
      <div className={s.itemBody}>
        <p className={s.itemName}>
          {i.styleSlug ? (
            <PrefetchLink to={`/styles/${i.styleSlug}`}>{i.styleName}</PrefetchLink>
          ) : (
            i.styleName
          )}
          {i.qty > 1 && ` × ${i.qty}`}
        </p>
        <p className={s.itemMeta}>
          {[i.ownFabric ? 'In your own fabric' : i.fabricName, ...(i.selectionLabels || [])].filter(Boolean).join(' · ')}
        </p>
        {i.monogram && <p className={s.itemMeta}>Monogram “{i.monogram}”</p>}
        {i.ownFabric && (
          <p className={s.itemMeta}>
            <Scissors size={13} aria-hidden="true" />{' '}
            {i.ownFabric.receivedAt
              ? `We have your fabric (since ${formatDate(i.ownFabric.receivedAt, { day: 'numeric', month: 'short' })})`
              : 'Waiting for your fabric'}
          </p>
        )}
        <MeasureNote i={i} />
      </div>
      <p className={s.itemPrice}>{formatNaira(i.lineTotal)}</p>
    </li>
  );
}

function PayBalance({ order, prominent }) {
  const { pay, sheet } = usePayment();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      await pay(await ordersApi.payBalance(order.id));
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        size={prominent ? 'lg' : 'md'}
        variant={prominent ? 'primary' : 'secondary'}
        loading={busy}
        onClick={start}
        fullWidth={prominent}
      >
        Pay balance · {formatNaira(order.balanceDue)}
      </Button>
      {sheet}
    </>
  );
}

function AttachMeasurements({ order }) {
  const qc = useQueryClient();
  const { data: profiles = [] } = useQuery({
    queryKey: qk.measurements,
    queryFn: measurementsApi.list,
  });
  const [value, setValue] = useState(null);
  const pending = order.items.filter((i) => isTailored(i) && !i.measurements);
  const attach = useMutation({
    mutationFn: (profile) =>
      ordersApi.attachMeasurements(order.id, { items: pending.map((i) => i.id), profile }),
    onSuccess: (o) => {
      qc.setQueryData(qk.order(order.id), o);
      qc.invalidateQueries({ queryKey: ['me', 'orders'] });
      toast.success('Measurements added', {
        description: 'Your tailor has them. Cutting can begin.',
      });
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <section className={clsx(s.panel, s.callout)} aria-labelledby="attach-title">
      <h2 id="attach-title" className={s.panelTitle}>
        <Ruler size={18} aria-hidden="true" /> Add your measurements
      </h2>
      <p className={s.muted}>
        For {pending.map(garmentName).join(', ')}. We hold your place in the queue and start
        cutting as soon as they’re in.
      </p>
      <MeasurementChoice
        name="attach"
        profiles={profiles}
        value={value}
        allowLater={false}
        allowVisit={false}
        onChange={(v) => {
          if (v.created) qc.invalidateQueries({ queryKey: qk.measurements });
          setValue(v);
        }}
      />
      <div className={s.row}>
        <Button
          disabled={!value?.profile}
          loading={attach.isPending}
          onClick={() => attach.mutate(value.profile)}
        >
          Use these measurements
        </Button>
        <Button variant="ghost" to={`/book?type=measurement&order=${order.id}`}>
          Book a measurement visit instead
        </Button>
      </div>
    </section>
  );
}

/** Where and how to get their own fabric to us, until the workshop has it. */
function FabricHandover({ order }) {
  const site = useSite();
  const waiting = order.items.filter((i) => i.ownFabric && !i.ownFabric.receivedAt);
  const courier = waiting.some((i) => i.ownFabric.handover === 'courier');
  const address = site.addressLine || site.address?.join(', ');
  return (
    <section className={clsx(s.panel, s.callout)} aria-labelledby="fabric-title">
      <h2 id="fabric-title" className={s.panelTitle}>
        <Scissors size={18} aria-hidden="true" /> {courier ? 'Send us your fabric' : 'Bring us your fabric'}
      </h2>
      <ul className={s.fabricList}>
        {waiting.map((i) => (
          <li key={i.id}>
            <strong>{i.styleName}</strong>: {i.ownFabric.description}
            {i.ownFabric.yards ? ` (${i.ownFabric.yards} yards)` : ''}
          </li>
        ))}
      </ul>
      <p className={s.muted}>
        {courier ? 'Send it' : 'Bring it'} to <strong>{address}</strong>
        {courier ? '' : ' during opening hours'}, with <strong>{order.orderNo}</strong> written on the bag
        {courier ? ' or parcel' : ''}. We start cutting as soon as it’s here, and you’ll see it ticked off on this page.
      </p>
      <div className={s.row}>
        <Button variant="secondary" size="sm" iconLeft={<MapPin size={15} />} href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(site.mapQuery || address)}`} target="_blank" rel="noreferrer">
          Directions
        </Button>
        {site.phone && (
          <Button variant="ghost" size="sm" href={`tel:${site.phone.replace(/\s/g, '')}`}>
            Call {site.phone}
          </Button>
        )}
      </div>
    </section>
  );
}

function ReviewForm({ order, autoOpen }) {
  const qc = useQueryClient();
  const ref = useRef(null);
  const [open, setOpen] = useState(autoOpen);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState([]); // { key, preview, publicId?, status }
  const [error, setError] = useState(null);

  useEffect(() => {
    if (autoOpen) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [autoOpen]);
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const addPhotos = async (files) => {
    const room = 4 - photos.length;
    const picked = [...files].filter((f) => f.type.startsWith('image/')).slice(0, room);
    if (files.length > room) toast('Up to 4 photos per review');
    for (const file of picked) {
      const key = `${file.name}-${file.size}-${Math.random()}`;
      setPhotos((p) => [...p, { key, preview: URL.createObjectURL(file), status: 'uploading' }]);
      try {
        const params = await reviewsApi.signature();
        const up = await uploadFile(params, file);
        setPhotos((p) =>
          p.map((x) => (x.key === key ? { ...x, publicId: up.publicId, status: 'done' } : x))
        );
      } catch (e) {
        setPhotos((p) => p.filter((x) => x.key !== key));
        toast.error(`Couldn’t upload ${file.name}`, { description: e.message });
      }
    }
  };

  const submit = useMutation({
    mutationFn: () =>
      reviewsApi.create({
        order: order.id,
        rating,
        text: text || undefined,
        images: photos.filter((p) => p.publicId).map((p) => p.publicId),
      }),
    onSuccess: (review) => {
      qc.setQueryData(qk.order(order.id), (o) => (o ? { ...o, review, canReview: false } : o));
      qc.invalidateQueries({ queryKey: ['me', 'orders'] });
      toast.success('Thank you for your review', {
        description: 'It will appear on the style page once our team has read it.',
      });
    },
    onError: (e) => setError(e.fields?.rating || e.message),
  });

  if (!open)
    return (
      <section className={clsx(s.panel, s.reviewPrompt)} ref={ref}>
        <div>
          <h2 className={s.panelTitle}>How did it turn out?</h2>
          <p className={s.muted}>
            A few words and a photo help the next customer choose, and tell your tailor how they
            did.
          </p>
        </div>
        <Button iconLeft={<Star size={16} />} onClick={() => setOpen(true)}>
          Write a review
        </Button>
      </section>
    );

  const uploading = photos.some((p) => p.status === 'uploading');
  return (
    <section className={s.panel} ref={ref} aria-labelledby="review-title">
      <h2 id="review-title" className={s.panelTitle}>
        Review your {order.items.find((i) => !isProduct(i))?.styleName}
      </h2>
      <fieldset className={s.stars} onMouseLeave={() => setHover(0)}>
        <legend className={s.label}>Your rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            className={clsx(s.star, (hover || rating) >= n && s.starOn)}
            onMouseEnter={() => setHover(n)}
          >
            <input
              type="radio"
              name="rating"
              value={n}
              checked={rating === n}
              onChange={() => {
                setRating(n);
                setError(null);
              }}
              className="visually-hidden"
            />
            <Star size={28} aria-hidden="true" fill="currentColor" />
            <span className="visually-hidden">
              {n} star{n > 1 ? 's' : ''}
            </span>
          </label>
        ))}
      </fieldset>
      <Textarea
        label="Tell us about it"
        optional
        rows={4}
        maxLength={2000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="The fit, the fabric, how it felt on the day…"
      />
      <div>
        <p className={s.label}>Photos (optional, up to 4)</p>
        <ul className={s.photos}>
          {photos.map((p) => (
            <li key={p.key} className={clsx(s.photo, p.status === 'uploading' && s.photoBusy)}>
              <img src={p.preview} alt="" />
              <button
                type="button"
                className={s.photoRemove}
                aria-label="Remove photo"
                onClick={() => setPhotos((x) => x.filter((y) => y.key !== p.key))}
              >
                <X size={14} />
              </button>
            </li>
          ))}
          {photos.length < 4 && (
            <li>
              <label className={s.addPhoto}>
                <Camera size={20} aria-hidden="true" />
                <span>Add photo</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="visually-hidden"
                  onChange={(e) => addPhotos(e.target.files)}
                />
              </label>
            </li>
          )}
        </ul>
      </div>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <div className={s.row}>
        <Button
          loading={submit.isPending}
          disabled={uploading}
          onClick={() => {
            if (!rating) return setError('Choose a rating from 1 to 5 stars');
            submit.mutate();
          }}
        >
          {uploading ? 'Uploading photos…' : 'Send review'}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Not now
        </Button>
      </div>
    </section>
  );
}

function OrderView({ order, autoReview }) {
  const [downloading, setDownloading] = useState(false);
  const mode = useOrderStream(order, {
    onChange: (next) =>
      toast(`Your order is now: ${statusLabel(next.status, order.kind)}`, {
        description: next.status === 'ready' ? 'It’s ready for you.' : undefined,
      }),
  });
  const appt = order.appointment;
  const active = !['delivered', 'cancelled'].includes(order.status);
  const ready = order.status === 'ready';
  const market = order.kind === 'market';

  const invoice = async () => {
    setDownloading(true);
    try {
      await ordersApi.invoice(order.id, order.orderNo);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <PrefetchLink to="/account/orders" className={s.back}>
        <ArrowLeft size={16} aria-hidden="true" /> All orders
      </PrefetchLink>

      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>
            Order {order.orderNo}
            {active && (
              <span
                className={clsx(s.live, mode === 'live' && s.liveOn)}
                title={mode === 'live' ? 'Updates appear here instantly' : 'Checking for updates'}
              >
                <span aria-hidden="true" /> {mode === 'live' ? 'Live' : 'Updating'}
              </span>
            )}
          </p>
          <h1 className={s.title}>{statusLabel(order.status, order.kind)}</h1>
          <p className={s.muted}>
            Placed {formatDate(order.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })}
            {order.dueDate && active && (
              <> · expected around {formatDate(order.dueDate, { day: 'numeric', month: 'long' })}</>
            )}
          </p>
        </div>
        <StatusBadge status={order.status} kind={order.kind} size="md" />
      </header>
      {active && <StageProgress status={order.status} kind={order.kind} className={s.progress} />}

      {ready && order.canPayBalance && (
        <section className={clsx(s.panel, s.readyCallout)}>
          <PackageCheck size={28} aria-hidden="true" />
          <div>
            <h2 className={s.panelTitle}>
              {market ? 'Your order is packed' : 'Your garment is ready'}
            </h2>
            <p className={s.muted}>
              Pay the balance and we’ll{' '}
              {order.delivery?.method === 'delivery'
                ? 'send it out with a rider'
                : 'have it pressed and waiting for you'}
              .
            </p>
          </div>
          <div className={s.readyAction}>
            <PayBalance order={order} prominent />
          </div>
        </section>
      )}
      {ready && !order.canPayBalance && (
        <section className={clsx(s.panel, s.readyCallout)}>
          <PackageCheck size={28} aria-hidden="true" />
          <div>
            <h2 className={s.panelTitle}>
              {market ? 'Your order is packed' : 'Your garment is ready'}
            </h2>
            <p className={s.muted}>
              {order.delivery?.method === 'delivery'
                ? 'It’s on its way to you. The rider will call before arriving.'
                : market
                  ? 'Come and collect it from the workshop whenever suits you.'
                  : 'Come and collect it from the workshop. Try it on before you leave.'}
            </p>
          </div>
        </section>
      )}

      {order.awaitingMeasurements && ATTACHABLE.includes(order.status) && (
        <AttachMeasurements order={order} />
      )}
      {order.awaitingFabric && order.status !== 'cancelled' && <FabricHandover order={order} />}
      {order.canReview && <ReviewForm order={order} autoOpen={autoReview} />}
      {order.review && (
        <section className={clsx(s.panel, s.reviewDone)}>
          <span className={s.starsSmall} role="img" aria-label={`${order.review.rating} out of 5`}>
            {'★'.repeat(order.review.rating)}
            <span>{'★'.repeat(5 - order.review.rating)}</span>
          </span>
          <p className={s.muted}>
            {order.review.approved
              ? 'Your review is live on the style page. Thank you.'
              : 'Thank you for your review. It will appear once our team has read it.'}
          </p>
        </section>
      )}

      <div className={s.grid}>
        <section className={s.panel} aria-labelledby="tl-title">
          <h2 id="tl-title" className={s.panelTitle}>
            {market ? (
              <PackageCheck size={18} aria-hidden="true" />
            ) : (
              <Scissors size={18} aria-hidden="true" />
            )}{' '}
            {market ? 'Your order' : 'In the workshop'}
          </h2>
          <OrderTimeline order={order} />
        </section>

        <div className={s.side}>
          <section className={s.panel} aria-labelledby="items-title">
            <h2 id="items-title" className={s.panelTitle}>
              {market
                ? 'Your items'
                : order.kind === 'mixed'
                  ? 'Your garments and items'
                  : 'Your garments'}
            </h2>
            <ul className={s.items}>
              {order.items.map((i) => (
                <OrderItem key={i.id} i={i} />
              ))}
            </ul>
            <dl className={s.money}>
              <div>
                <dt>Subtotal</dt>
                <dd>{formatNaira(order.subtotal)}</dd>
              </div>
              <div>
                <dt>Delivery</dt>
                <dd>{order.deliveryFee ? formatNaira(order.deliveryFee) : 'Free'}</dd>
              </div>
              <div className={s.moneyTotal}>
                <dt>Total</dt>
                <dd>{formatNaira(order.total)}</dd>
              </div>
              <div>
                <dt>Paid so far</dt>
                <dd>{formatNaira(order.amountPaid)}</dd>
              </div>
              {order.balanceDue > 0 && (
                <div className={s.moneyDue}>
                  <dt>Balance</dt>
                  <dd>{formatNaira(order.balanceDue)}</dd>
                </div>
              )}
            </dl>
            {order.canPayBalance && !ready && (
              <div className={s.payEarly}>
                <PayBalance order={order} />
                <p className={s.small}>Due when it’s ready. You can pay early if you like.</p>
              </div>
            )}
            <Button
              variant="ghost"
              size="sm"
              iconLeft={<Download size={15} />}
              loading={downloading}
              onClick={invoice}
            >
              Download invoice (PDF)
            </Button>
          </section>

          {appt && (
            <section className={s.panel} aria-labelledby="appt-title">
              <h2 id="appt-title" className={s.panelTitle}>
                {APPOINTMENT_TYPE_LABELS[appt.type]}{' '}
                <Badge tone={appt.status === 'confirmed' ? 'success' : 'neutral'}>
                  {appt.status}
                </Badge>
              </h2>
              <p className={s.muted}>
                {formatSlot(appt.start)} ·{' '}
                {appt.type === 'home_visit' ? appt.address?.line1 : appt.location}
              </p>
              {['pending', 'confirmed'].includes(appt.status) &&
                new Date(appt.start) > new Date() && (
                  <Button
                    variant="secondary"
                    size="sm"
                    iconLeft={<CalendarPlus size={15} />}
                    onClick={() =>
                      downloadIcs({
                        uid: appt.id,
                        title: `North Wear: ${APPOINTMENT_TYPE_LABELS[appt.type]}`,
                        start: appt.start,
                        end: appt.end,
                        location: appt.type === 'home_visit' ? appt.address?.line1 : appt.location,
                        description: `Order ${order.orderNo}`,
                        url: window.location.href,
                      })
                    }
                  >
                    Add to calendar
                  </Button>
                )}
            </section>
          )}

          <section className={s.panel} aria-labelledby="del-title">
            <h2 id="del-title" className={s.panelTitle}>
              {order.delivery?.method === 'delivery' ? (
                <Truck size={18} aria-hidden="true" />
              ) : (
                <Store size={18} aria-hidden="true" />
              )}
              {order.delivery?.method === 'delivery' ? 'Delivery' : 'Collection'}
            </h2>
            <p className={s.muted}>
              {order.delivery?.method === 'delivery' ? (
                <>
                  <MapPin size={14} aria-hidden="true" />{' '}
                  {[
                    order.delivery.address?.line1,
                    order.delivery.address?.city,
                    order.delivery.address?.state,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </>
              ) : (
                'From the workshop: 14 Bompai Road, Nassarawa, Kano.'
              )}
            </p>
            {order.tailors?.length > 0 && (
              <p className={s.muted}>Made by {order.tailors.map((t) => t.name).join(' and ')}.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

export default function OrderPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({ queryKey: qk.order(id), queryFn: () => ordersApi.get(id) });

  if (isLoading)
    return (
      <div className={s.loading} aria-busy="true">
        <Skeleton height={40} width="40%" />
        <Skeleton height={12} radius={6} />
        <div className={s.grid}>
          <Skeleton height={420} radius={12} />
          <Skeleton height={320} radius={12} />
        </div>
      </div>
    );
  if (isError)
    return (
      <EmptyState
        title={error.status === 404 ? 'We couldn’t find that order' : 'We couldn’t load this order'}
        description={error.message}
        action={
          error.status === 404 ? (
            <Button to="/account/orders">All orders</Button>
          ) : (
            <Button onClick={() => refetch()}>Try again</Button>
          )
        }
      />
    );
  return (
    <>
      <Seo title={`Order ${order.orderNo}`} noindex />
      <OrderView order={order} autoReview={params.get('review') === '1'} />
    </>
  );
}
