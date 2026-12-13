import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Camera, Mail, Phone, Send, X } from 'lucide-react';
import { STYLE_REQUEST_STATUS_LABELS, WEARER_LABELS } from '@northwear/shared/constants';
import { styleDeclineInput, styleQuoteInput } from '@northwear/shared/schemas';
import { adminStyleRequestsApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { imageUrl } from '@/lib/media';
import { formatDate, formatNaira, formatNairaRange, timeAgo } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, Drawer, EmptyState, Input, Skeleton, Tabs, Textarea } from '@/components/ui';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import s from './commerce.module.scss';
import y from './yourStylesAdmin.module.scss';

const TONE = { new: 'gold', quoted: 'success', ordered: 'accent', declined: 'outline', cancelled: 'outline' };
const TABS = [
  { id: 'new', label: 'Needs a price' },
  { id: 'quoted', label: 'Priced' },
  { id: 'ordered', label: 'Ordered' },
  { id: 'all', label: 'All' },
];
const DEFAULT_DAYS = 21;

/** Map a zod error to { field: message }, first message per field. */
const fieldErrors = (error) => {
  const out = {};
  for (const issue of error.issues) out[issue.path[0]] ??= issue.message;
  return out;
};

/** After any change: refresh every tab, its counts, and the bell. */
function useRefresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['admin', 'style-requests'] });
    qc.invalidateQueries({ queryKey: ['admin', 'desk'] });
  };
}

/** Price the design. Re-pricing an already priced one updates the customer's bag too. */
function QuoteForm({ r, onDone }) {
  const refresh = useRefresh();
  const [price, setPrice] = useState(r.quote?.price ? String(r.quote.price) : r.estimate ? String(Math.round(r.estimate.high / 1000) * 1000) : '');
  const [days, setDays] = useState(String(r.quote?.turnaroundDays || DEFAULT_DAYS));
  const [message, setMessage] = useState(r.quote?.message || '');
  const [errors, setErrors] = useState({});
  const send = useMutation({
    mutationFn: (body) => adminStyleRequestsApi.quote(r.id, body),
    onSuccess: () => {
      refresh();
      toast.success(r.quote ? 'New price sent to the customer' : 'Price sent to the customer');
      onDone();
    },
    onError: (err) => (err.fields ? setErrors(err.fields) : toast.error(err.message)),
  });

  const submit = (e) => {
    e.preventDefault();
    const parsed = styleQuoteInput.safeParse({ price: Number(price.replace(/[^\d]/g, '')), turnaroundDays: Number(days), message: message.trim() || undefined });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    send.mutate(parsed.data);
  };

  return (
    <form className={y.form} onSubmit={submit} noValidate>
      <h3 className={y.formTitle}>{r.quote ? 'Change the price' : 'Send a price'}</h3>
      <div className={y.twoCol}>
        <Input label="Price" prefix="₦" inputMode="numeric" required value={price} onChange={(e) => setPrice(e.target.value)} error={errors.price} hint="Fabric and making, all in" />
        <Input label="Ready in" suffix="days" type="number" min={1} max={180} required value={days} onChange={(e) => setDays(e.target.value)} error={errors.turnaroundDays} />
      </div>
      <Textarea label="Note to the customer" optional rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} error={errors.message} placeholder="e.g. We’ll use a tonal thread for the embroidery, as in your photo." />
      <Button type="submit" iconRight={<Send size={15} />} loading={send.isPending}>
        {r.quote ? 'Send the new price' : 'Send price'}
      </Button>
    </form>
  );
}

/** Turn the design down, with a reason the customer will read. */
function DeclineForm({ r, onDone, onCancel }) {
  const refresh = useRefresh();
  const [message, setMessage] = useState('');
  const [error, setError] = useState();
  const send = useMutation({
    mutationFn: (body) => adminStyleRequestsApi.decline(r.id, body),
    onSuccess: () => {
      refresh();
      toast.success('The customer has been told');
      onDone();
    },
    onError: (err) => setError(err.fields?.message || err.message),
  });
  const submit = (e) => {
    e.preventDefault();
    const parsed = styleDeclineInput.safeParse({ message: message.trim() });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    send.mutate(parsed.data);
  };
  return (
    <form className={y.form} onSubmit={submit} noValidate>
      <h3 className={y.formTitle}>Turn it down</h3>
      <Textarea label="Why? (the customer reads this)" required rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} error={error} placeholder="e.g. This beading needs a specialist we don’t have. Could we suggest something close instead?" />
      <div className={y.formActions}>
        <Button type="submit" loading={send.isPending}>
          Turn down and email them
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Keep it
        </Button>
      </div>
    </form>
  );
}

/** Everything about one design, and the two things the team can do with it. */
function RequestDetail({ r, onClose }) {
  const [declining, setDeclining] = useState(false);
  const open = r.status === 'new' || r.status === 'quoted';
  return (
    <div className={s.drawerBody}>
      <div className={y.detailHead}>
        <Badge tone={TONE[r.status]}>{STYLE_REQUEST_STATUS_LABELS[r.status]}</Badge>
        <span className={s.mutedSmall}>Sent {formatDate(r.createdAt)}</span>
      </div>

      {r.photos.length > 0 ? (
        <div className={y.photos}>
          {r.photos.map((p) => (
            <a key={p.url} href={assetUrl(p.url)} target="_blank" rel="noreferrer" title="Open full size">
              <img src={assetUrl(imageUrl(p.url, { w: 400, h: 500 }))} alt="The customer’s design" loading="lazy" />
            </a>
          ))}
        </div>
      ) : (
        <p className={s.mutedSmall}>No photos, just the description.</p>
      )}

      <section>
        <h3 className={s.subhead}>What they want</h3>
        <p className={y.description}>{r.description}</p>
        <p className={s.mutedSmall}>For {WEARER_LABELS[r.gender]?.toLowerCase()}</p>
      </section>

      <section className={y.facts}>
        <div>
          <h3 className={s.subhead}>Fabric</h3>
          {r.fabric ? (
            <p className={y.fabric}>
              <FabricSwatch fabric={r.fabric} size={28} />
              <span>
                <PrefetchLink to={`/fabrics/${r.fabric.slug}`} target="_blank">
                  {r.fabric.name}
                </PrefetchLink>
                <span className={s.mutedSmall}>
                  {formatNaira(r.fabric.pricePerYard)} a yard{!r.fabric.available && ' · no longer in the library'}
                </span>
              </span>
            </p>
          ) : (
            <p className={s.mutedSmall}>The fabric has been removed.</p>
          )}
        </div>
        <div>
          <h3 className={s.subhead}>Customer</h3>
          {r.customer ? (
            <div className={y.customer}>
              <span className={s.strong}>{r.customer.name}</span>
              <a href={`mailto:${r.customer.email}`}>
                <Mail size={13} aria-hidden="true" /> {r.customer.email}
              </a>
              {r.customer.phone && (
                <a href={`tel:${r.customer.phone}`}>
                  <Phone size={13} aria-hidden="true" /> {r.customer.phone}
                </a>
              )}
            </div>
          ) : (
            <p className={s.mutedSmall}>Account closed</p>
          )}
        </div>
      </section>

      {r.estimate && (
        <p className={y.estimate}>
          Our usual rate for this: <strong>{formatNairaRange(r.estimate)}</strong>
          <span className={s.mutedSmall}> (making, plus the fabric it usually takes). Add for heavy embroidery or beading.</span>
        </p>
      )}

      {r.quote && (
        <p className={y.quoted}>
          Priced at <strong>{formatNaira(r.quote.price)}</strong>, ready in {r.quote.turnaroundDays} days{r.quote.by && `, by ${r.quote.by}`}, {timeAgo(r.quote.at)}.
          {r.quote.message && <span className={y.note}>“{r.quote.message}”</span>}
        </p>
      )}
      {r.declineMessage && <p className={y.note}>Turned down: “{r.declineMessage}”</p>}
      {r.order && (
        <p>
          Bought: <PrefetchLink to={`/admin/orders/${r.order.id}`}>order {r.order.orderNo}</PrefetchLink>
        </p>
      )}

      {open &&
        (declining ? (
          <DeclineForm r={r} onDone={onClose} onCancel={() => setDeclining(false)} />
        ) : (
          <>
            <QuoteForm key={r.id + (r.quote?.at || '')} r={r} onDone={onClose} />
            <Button variant="ghost" size="sm" iconLeft={<X size={15} />} onClick={() => setDeclining(true)} className={y.declineToggle}>
              We can’t make this one
            </Button>
          </>
        ))}
    </div>
  );
}

function RequestList({ status, onOpen }) {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminStyleRequests(status), queryFn: () => adminStyleRequestsApi.list(status), placeholderData: keepPreviousData });
  if (isLoading) return <Skeleton height={240} radius={12} />;
  if (isError) return <EmptyState compact title="Couldn’t load the designs" action={<Button onClick={() => refetch()}>Try again</Button>} />;
  const list = data?.items || [];
  if (!list.length) {
    return <EmptyState compact icon={<Camera />} title={status === 'new' ? 'Nothing waiting for a price' : 'Nothing here yet'} description={status === 'new' ? 'When a customer sends a photo of a style they want made, it lands here.' : undefined} />;
  }
  return (
    <ul className={y.list}>
      {list.map((r) => (
        <li key={r.id}>
          <button type="button" className={y.row} onClick={() => onOpen(r.id)}>
            <span className={y.thumb}>{r.photos[0] ? <img src={assetUrl(imageUrl(r.photos[0].url, { w: 120, h: 150 }))} alt="" loading="lazy" /> : <FabricSwatch fabric={r.fabric} size="100%" className={y.thumbSwatch} />}</span>
            <span className={y.rowBody}>
              <span className={y.rowTitle}>
                {r.garment} in {r.fabric?.name || 'a removed fabric'}
              </span>
              <span className={s.mutedSmall}>
                {r.customer?.name || 'Closed account'} · {timeAgo(r.createdAt)}
              </span>
              <span className={y.rowDesc}>{r.description}</span>
            </span>
            <span className={y.rowSide}>
              <Badge tone={TONE[r.status]} size="sm">
                {STYLE_REQUEST_STATUS_LABELS[r.status]}
              </Badge>
              <span className={y.rowPrice}>{r.quote ? formatNaira(r.quote.price) : r.estimate ? `~${formatNaira(r.estimate.low)}` : '—'}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Your own style" requests: designs customers have sent to be sewn in one of our
 * fabrics. The team prices each one (or turns it down); the customer then buys it from
 * their account like any other garment.
 */
export default function YourStylesAdminPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'new';
  const openId = params.get('request');

  // Counts for the tabs come with any list; "all" also finds a request opened from a link.
  const { data: all } = useQuery({ queryKey: qk.adminStyleRequests('all'), queryFn: () => adminStyleRequestsApi.list('all'), placeholderData: keepPreviousData });
  const counts = all?.counts || {};
  const current = openId ? all?.items.find((r) => r.id === openId) : null;

  const set = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    setParams(next, { replace: true });
  };
  // A link to a closed request opens it on the tab it now belongs to.
  useEffect(() => {
    if (current && !params.get('tab') && current.status !== 'new') set({ tab: 'all' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const count = (id) => (id === 'all' ? Object.values(counts).reduce((a, b) => a + b, 0) : counts[id] || 0);

  return (
    <div className={s.page} style={{ maxWidth: 960 }}>
      <Seo title="Own styles" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Commerce</p>
          <h1 className={s.title}>Own styles</h1>
          <p className={s.muted}>Designs customers have sent to be sewn in one of our fabrics. Send each a price (it’s emailed to them), or turn it down with a reason. Once priced, they buy it from their account.</p>
        </div>
      </header>
      <Tabs
        value={tab}
        onChange={(id) => set({ tab: id === 'new' ? null : id })}
        items={TABS.map((t) => ({
          id: t.id,
          label: t.label,
          count: count(t.id),
          content: <RequestList status={t.id} onOpen={(id) => set({ request: id })} />,
        }))}
      />
      <Drawer open={!!current} onClose={() => set({ request: null })} title={current ? `${current.garment} in ${current.fabric?.name || 'a removed fabric'}` : ''} width={520}>
        {current && <RequestDetail key={current.id} r={current} onClose={() => set({ request: null })} />}
      </Drawer>
    </div>
  );
}
