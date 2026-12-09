import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Camera,
  Check,
  Download,
  Mail,
  MapPin,
  Phone,
  Ruler,
  Scissors,
  Send,
  Store,
  Truck,
  X,
} from 'lucide-react';
import {
  APPOINTMENT_TYPE_LABELS,
  MANUAL_PAYMENT_METHODS,
  MEASUREMENT_FIELDS,
  ORDER_STAGES,
  ORDER_STATUS,
  ORDER_STATUS_LABELS,
  OWN_FABRIC_HANDOVER_LABELS,
  unitLabel,
} from '@northwear/shared/constants';
import { fieldLabel, measurementWarnings, rangeError } from '@northwear/shared/measurements';
import { isTailored } from '@northwear/shared/pricing';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { uploadFile } from '@/lib/upload';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import {
  Badge,
  Button,
  Checkbox,
  Drawer,
  EmptyState,
  Img,
  Input,
  RadioCards,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { OrderTimeline, StatusBadge } from '@/components/orders/OrderTimeline';
import { ActivityLog, HolderLine } from '@/components/admin/OrderActivity';
import { formatSlot } from '@/components/booking/SlotPicker';
import s from '../commerce.module.scss';

const nextStage = (status) => {
  if (status === 'awaiting_measurements') return 'received';
  const i = ORDER_STAGES.indexOf(status);
  return ORDER_STAGES[Math.min(i + 1, ORDER_STAGES.length - 1)] || status;
};
const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

function useOrderMutation(id, fn, success) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (order, vars) => {
      qc.setQueryData(qk.adminOrder(id), order);
      qc.invalidateQueries({ queryKey: ['admin', 'orders', 'list'] });
      qc.invalidateQueries({ queryKey: qk.adminBoard });
      qc.invalidateQueries({ queryKey: qk.adminCommerceStats });
      qc.invalidateQueries({ queryKey: qk.adminMyWork });
      if (success) toast.success(typeof success === 'function' ? success(order, vars) : success);
    },
    onError: (e) => toast.error(e.message),
  });
}

function StatusPanel({ order }) {
  const [status, setStatus] = useState(() => nextStage(order.status));
  const [note, setNote] = useState('');
  const [notify, setNotify] = useState(true);
  const [photos, setPhotos] = useState([]);
  const update = useOrderMutation(
    order.id,
    (body) => adminCommerceApi.setStatus(order.id, body),
    (o) => `Now ${ORDER_STATUS_LABELS[o.status]}${notify ? '. Customer told.' : '.'}`
  );

  useEffect(() => setStatus(nextStage(order.status)), [order.status]);

  const addPhotos = async (files) => {
    for (const file of [...files].slice(0, 6 - photos.length)) {
      const key = `${file.name}-${Math.random()}`;
      setPhotos((p) => [...p, { key, preview: URL.createObjectURL(file), busy: true }]);
      try {
        const up = await uploadFile(await adminCommerceApi.photoSignature(order.id), file);
        setPhotos((p) =>
          p.map((x) => (x.key === key ? { ...x, publicId: up.publicId, busy: false } : x))
        );
      } catch (e) {
        setPhotos((p) => p.filter((x) => x.key !== key));
        toast.error(`Couldn’t upload ${file.name}`, { description: e.message });
      }
    }
  };
  const busy = photos.some((p) => p.busy);
  const submit = () =>
    update.mutate(
      {
        status,
        note: note || undefined,
        notify,
        photos: photos.map((p) => p.publicId).filter(Boolean),
      },
      {
        onSuccess: () => {
          setNote('');
          setPhotos([]);
        },
      }
    );

  return (
    <section className={s.panel} aria-labelledby="st-title">
      <h2 id="st-title" className={s.panelTitle}>
        Update progress
      </h2>
      <Select
        label="Stage"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
        options={ORDER_STATUS.values.map((v) => ({
          value: v,
          label: v === order.status ? `${ORDER_STATUS_LABELS[v]} (now)` : ORDER_STATUS_LABELS[v],
        }))}
      />
      <Textarea
        label="Note for the customer"
        optional
        rows={2}
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Sleeves taken in 1 cm after the fitting."
      />
      <div>
        <ul className={s.photos}>
          {photos.map((p) => (
            <li key={p.key} className={clsx(s.photo, p.busy && s.photoBusy)}>
              <img src={p.preview} alt="" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => setPhotos((x) => x.filter((y) => y.key !== p.key))}
              >
                <X size={13} />
              </button>
            </li>
          ))}
          {photos.length < 6 && (
            <li>
              <label className={s.addPhoto}>
                <Camera size={18} aria-hidden="true" /> Photo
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
      <Checkbox
        label="Email the customer"
        checked={notify}
        onChange={(e) => setNotify(e.target.checked)}
      />
      <Button
        iconLeft={<Send size={15} />}
        loading={update.isPending}
        disabled={busy || (status === order.status && !note && !photos.length)}
        onClick={submit}
      >
        {status === order.status ? 'Add update' : `Move to ${ORDER_STATUS_LABELS[status]}`}
      </Button>
    </section>
  );
}

/** Garments are measured, Market cloth we sew included; ready-made Market goods never are. */
const tailoredItems = (order) => order.items.filter(isTailored);
const garmentName = (i) => (i.sewing ? `${i.sewing.styleName} in ${i.name}` : i.styleName);

/** The measurements a garment will be cut to, or what we're still waiting for. */
/** The customer's own cloth on a garment: what they said, and the tick that lets cutting start. */
function OwnFabric({ order, i }) {
  const mark = useOrderMutation(
    order.id,
    (received) => adminCommerceApi.fabricReceived(order.id, i.id, received),
    (_o, received) => (received ? 'Fabric received. The customer can see it on their order.' : 'Marked as not received')
  );
  const f = i.ownFabric;
  return (
    <div className={s.ownFabric}>
      <p className={s.mutedSmall}>
        <Scissors size={12} aria-hidden="true" /> <strong>Customer’s own fabric:</strong> “{f.description}”
        {f.yards ? ` · ${f.yards} yards` : ' · yards not given'} · {OWN_FABRIC_HANDOVER_LABELS[f.handover]?.replace('I’ll', 'they’ll')}
      </p>
      {f.receivedAt ? (
        <p className={s.ownFabricDone}>
          <Check size={13} aria-hidden="true" /> Received{' '}
          {formatDate(f.receivedAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
          {f.receivedBy ? ` by ${f.receivedBy}` : ''}
          <Button size="sm" variant="ghost" loading={mark.isPending} onClick={() => mark.mutate(false)}>
            Undo
          </Button>
        </p>
      ) : (
        <div className={s.ownFabricWait}>
          <span className={s.flagGold}>Not here yet: no cutting until it arrives</span>
          <Button size="sm" variant="secondary" iconLeft={<Check size={14} />} loading={mark.isPending} onClick={() => mark.mutate(true)}>
            Fabric received
          </Button>
        </div>
      )}
    </div>
  );
}

function ItemMeasures({ i }) {
  if (!i.measurements) {
    return (
      <p className={s.flagGold}>
        <Ruler size={12} aria-hidden="true" />{' '}
        {i.measurementMode === 'visit'
          ? 'To be measured at the visit'
          : 'Customer will send measurements'}
      </p>
    );
  }
  return (
    <details className={s.measures}>
      <summary>
        <Ruler size={13} aria-hidden="true" /> {i.measurements.label} ({i.measurements.unit}
        {i.measurements.source === 'in_person' ? ', taken here' : ', customer’s own'})
      </summary>
      <dl>
        {MEASUREMENT_FIELDS.filter((f) => typeof i.measurements.values?.[f] === 'number').map(
          (f) => (
            <div key={f}>
              <dt>{fieldLabel(f, i.measurements.gender)}</dt>
              <dd>{i.measurements.values[f]}</dd>
            </div>
          )
        )}
      </dl>
    </details>
  );
}

function RecordMeasurements({ order, onClose }) {
  const garments = tailoredItems(order);
  const pending = garments.filter((i) => !i.measurements);
  const [form, setForm] = useState({
    label: `${order.contact?.name?.split(' ')[0] || 'Customer'} (workshop)`,
    gender: 'men',
    unit: 'cm',
    values: {},
    notes: '',
  });
  const [items, setItems] = useState(() => (pending.length ? pending : garments).map((i) => i.id));
  const [errors, setErrors] = useState({});
  const save = useOrderMutation(
    order.id,
    (body) => adminCommerceApi.recordMeasurements(order.id, body),
    'Measurements saved to the order and the customer’s account'
  );
  const warnings = useMemo(
    () => measurementWarnings(form.values, form.unit),
    [form.values, form.unit]
  );

  const setValue = (f, raw) => {
    const v = raw === '' ? undefined : Number(raw);
    setForm((x) => ({ ...x, values: { ...x.values, [f]: v } }));
    setErrors((e) => ({ ...e, [f]: v === undefined ? null : rangeError(f, v, form.unit) }));
  };

  return (
    <div className={s.drawerBody}>
      <Input
        label="Profile name"
        value={form.label}
        onChange={(e) => setForm((x) => ({ ...x, label: e.target.value }))}
      />
      <div className={s.twoCol}>
        <Select
          label="Cut"
          value={form.gender}
          onChange={(e) => setForm((x) => ({ ...x, gender: e.target.value }))}
          options={[
            { value: 'men', label: 'Men’s' },
            { value: 'women', label: 'Women’s' },
            { value: 'boys', label: 'Boys’' },
            { value: 'girls', label: 'Girls’' },
          ]}
        />
        <Select
          label="Unit"
          value={form.unit}
          onChange={(e) => setForm((x) => ({ ...x, unit: e.target.value }))}
          options={[
            { value: 'cm', label: 'Centimetres' },
            { value: 'in', label: 'Inches' },
          ]}
        />
      </div>
      <div className={s.measureGrid}>
        {MEASUREMENT_FIELDS.map((f) => (
          <Input
            key={f}
            label={fieldLabel(f, form.gender)}
            type="number"
            inputMode="decimal"
            step="0.5"
            suffix={form.unit}
            value={form.values[f] ?? ''}
            onChange={(e) => setValue(f, e.target.value)}
            error={errors[f] || undefined}
          />
        ))}
      </div>
      {warnings.length > 0 && (
        <ul className={s.warnings}>
          {warnings.map((w) => (
            <li key={w.field + w.message}>{w.message}</li>
          ))}
        </ul>
      )}
      <Textarea
        label="Notes"
        optional
        rows={2}
        value={form.notes}
        onChange={(e) => setForm((x) => ({ ...x, notes: e.target.value }))}
        placeholder="Prefers a looser fit at the chest."
      />
      <fieldset className={s.fieldset}>
        <legend>Apply to</legend>
        {garments.map((i) => (
          <Checkbox
            key={i.id}
            label={`${garmentName(i)}${i.measurements ? ' (replace existing)' : ''}`}
            checked={items.includes(i.id)}
            onChange={() =>
              setItems((x) => (x.includes(i.id) ? x.filter((y) => y !== i.id) : [...x, i.id]))
            }
          />
        ))}
      </fieldset>
      <div className={s.drawerActions}>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          loading={save.isPending}
          disabled={!items.length || Object.values(errors).some(Boolean)}
          onClick={() =>
            save.mutate(
              {
                ...form,
                notes: form.notes || undefined,
                values: Object.fromEntries(
                  Object.entries(form.values).filter(([, v]) => typeof v === 'number')
                ),
                items,
              },
              {
                onSuccess: onClose,
                onError: (e) =>
                  e.fields &&
                  setErrors(
                    Object.fromEntries(
                      Object.entries(e.fields).map(([k, v]) => [k.replace(/^values\./, ''), v])
                    )
                  ),
              }
            )
          }
        >
          Save measurements
        </Button>
      </div>
    </div>
  );
}

function PaymentsPanel({ order }) {
  const [amount, setAmount] = useState(order.balanceDue || '');
  const [method, setMethod] = useState('cash');
  const [note, setNote] = useState('');
  const record = useOrderMutation(
    order.id,
    (body) => adminCommerceApi.recordPayment(order.id, body),
    (_o, v) => `${formatNaira(v.amount)} recorded`
  );
  useEffect(() => setAmount(order.balanceDue || ''), [order.balanceDue]);

  return (
    <section className={s.panel} aria-labelledby="pay-title">
      <h2 id="pay-title" className={s.panelTitle}>
        Payments
      </h2>
      <dl className={s.money}>
        <div>
          <dt>Total</dt>
          <dd>{formatNaira(order.total)}</dd>
        </div>
        <div>
          <dt>
            Paid · {order.paymentPlan === 'deposit' ? 'deposit plan' : 'paid in full at checkout'}
          </dt>
          <dd>{formatNaira(order.amountPaid)}</dd>
        </div>
        <div className={order.balanceDue > 0 ? s.moneyDue : undefined}>
          <dt>Balance</dt>
          <dd>{order.balanceDue > 0 ? formatNaira(order.balanceDue) : 'Paid in full'}</dd>
        </div>
      </dl>
      {order.payments?.length > 0 && (
        <ul className={s.payList}>
          {order.payments.map((p) => (
            <li key={p.id}>
              <span>
                <strong>{formatNaira(p.amount)}</strong> · {p.method}
                <span className={s.mutedSmall}>
                  {' '}
                  {formatDate(p.paidAt || p.createdAt, {
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </span>
              <Badge
                tone={
                  p.status === 'success' ? 'success' : p.status === 'pending' ? 'gold' : 'outline'
                }
              >
                {p.statusLabel}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      {order.balanceDue > 0 && order.status !== 'cancelled' && (
        <div className={s.recordPay}>
          <p className={s.subhead}>Record a counter payment</p>
          <RadioCards
            name="pay-method"
            legend="Method"
            hideLegend
            size="sm"
            columns={3}
            value={method}
            onChange={setMethod}
            options={Object.entries(MANUAL_PAYMENT_METHODS).map(([value, label]) => ({
              value,
              label,
            }))}
          />
          <Input
            label="Amount"
            type="number"
            inputMode="numeric"
            prefix="₦"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            max={order.balanceDue}
          />
          <Input
            label="Reference or note"
            optional
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Transfer from GTBank, ref 0012…"
          />
          <Button
            variant="secondary"
            loading={record.isPending}
            disabled={!Number(amount)}
            onClick={() =>
              record.mutate(
                { amount: Number(amount), method, note: note || undefined },
                { onSuccess: () => setNote('') }
              )
            }
          >
            Record {Number(amount) ? formatNaira(Number(amount)) : 'payment'}
          </Button>
        </div>
      )}
    </section>
  );
}

function AssignPanel({ order }) {
  const { data: staff = [] } = useQuery({
    queryKey: qk.adminStaff,
    queryFn: adminCommerceApi.staff,
    staleTime: 5 * 60_000,
  });
  const [chosen, setChosen] = useState(order.assignedStaff || []);
  const [due, setDue] = useState(dateInput(order.dueDate));
  const save = useOrderMutation(
    order.id,
    (body) => adminCommerceApi.update(order.id, body),
    // Say who has been told, so nobody wonders whether the tailor knows.
    (_next, body) => {
      const added = (body.assignedStaff || []).filter((sid) => !(order.assignedStaff || []).includes(sid));
      const names = added.map((sid) => staff.find((st) => st.id === sid)?.name).filter(Boolean);
      return names.length ? `Saved. ${names.join(' and ')} will get an email and see it on their dashboard.` : 'Saved';
    }
  );
  useEffect(() => {
    setChosen(order.assignedStaff || []);
    setDue(dateInput(order.dueDate));
  }, [order.assignedStaff, order.dueDate]);
  const dirty =
    chosen.slice().sort().join() !== (order.assignedStaff || []).slice().sort().join() ||
    due !== dateInput(order.dueDate);

  return (
    <section className={s.panel} aria-labelledby="as-title">
      <h2 id="as-title" className={s.panelTitle}>
        Who has it
      </h2>
      <HolderLine holders={order.holders} />
      <fieldset className={s.fieldset}>
        <legend>Tailors on this order</legend>
        {staff.length === 0 && <p className={s.mutedSmall}>No staff set up yet.</p>}
        {staff.map((st) => (
          <Checkbox
            key={st.id}
            label={st.name}
            description={st.title}
            checked={chosen.includes(st.id)}
            onChange={() =>
              setChosen((x) => (x.includes(st.id) ? x.filter((y) => y !== st.id) : [...x, st.id]))
            }
          />
        ))}
      </fieldset>
      <Input
        label="Promised date"
        type="date"
        value={due}
        onChange={(e) => setDue(e.target.value)}
      />
      <Button
        variant="secondary"
        disabled={!dirty}
        loading={save.isPending}
        onClick={() =>
          save.mutate({ assignedStaff: chosen, dueDate: due ? `${due}T12:00:00+01:00` : null })
        }
      >
        Save
      </Button>
    </section>
  );
}

function NotesPanel({ order }) {
  const [text, setText] = useState('');
  const add = useOrderMutation(order.id, (t) => adminCommerceApi.addNote(order.id, t));
  return (
    <section className={s.panel} aria-labelledby="nt-title">
      <h2 id="nt-title" className={s.panelTitle}>
        Workshop notes <span className={s.mutedSmall}>(staff only)</span>
      </h2>
      {order.internalNotes?.length > 0 && (
        <ul className={s.notes}>
          {[...order.internalNotes].reverse().map((n) => (
            <li key={n.id}>
              <p>{n.text}</p>
              <span className={s.mutedSmall}>
                {n.by || 'Staff'} ·{' '}
                {formatDate(n.at, {
                  day: 'numeric',
                  month: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Textarea
        label="Add a note"
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Fabric cut short by 20 cm; ordered more."
      />
      <Button
        size="sm"
        variant="secondary"
        disabled={!text.trim()}
        loading={add.isPending}
        onClick={() => add.mutate(text.trim(), { onSuccess: () => setText('') })}
      >
        Add note
      </Button>
    </section>
  );
}

export default function OrderAdminPage() {
  const { id } = useParams();
  const [measuring, setMeasuring] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({ queryKey: qk.adminOrder(id), queryFn: () => adminCommerceApi.order(id) });

  if (isLoading)
    return (
      <div className={s.page}>
        <Skeleton height={48} width="40%" />
        <div className={s.detailGrid} style={{ marginTop: 24 }}>
          <Skeleton height={520} radius={12} />
          <Skeleton height={520} radius={12} />
        </div>
      </div>
    );
  if (isError)
    return (
      <div className={s.page}>
        <EmptyState
          title="Couldn’t load this order"
          description={error.message}
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      </div>
    );

  const appt = order.appointment;
  const invoice = async () => {
    setDownloading(true);
    try {
      await adminCommerceApi.invoice(order.id, order.orderNo);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className={s.page}>
      <Seo title={`Order ${order.orderNo}`} noindex />
      <PrefetchLink to="/admin/orders" className={s.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Orders
      </PrefetchLink>
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>
            Placed {formatDate(order.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <h1 className={s.title}>
            {order.orderNo} <StatusBadge status={order.status} size="md" />
          </h1>
        </div>
        <Button
          variant="secondary"
          iconLeft={<Download size={15} />}
          loading={downloading}
          onClick={invoice}
        >
          Invoice
        </Button>
      </header>

      <div className={s.detailGrid}>
        <div className={s.mainCol}>
          <section className={s.panel} aria-labelledby="cust-title">
            <h2 id="cust-title" className={s.panelTitle}>
              {order.customer?.id ? (
                <PrefetchLink to={`/admin/customers?open=${order.customer.id}`}>
                  {order.contact?.name || order.customer?.name}
                </PrefetchLink>
              ) : (
                order.contact?.name
              )}
            </h2>
            <p className={s.contact}>
              <a href={`tel:${order.contact?.phone}`}>
                <Phone size={14} aria-hidden="true" /> {order.contact?.phone}
              </a>
              <a href={`mailto:${order.contact?.email}`}>
                <Mail size={14} aria-hidden="true" /> {order.contact?.email}
              </a>
            </p>
            <p className={s.mutedSmall}>
              {order.delivery?.method === 'delivery' ? (
                <>
                  <Truck size={14} aria-hidden="true" /> Deliver to{' '}
                  {[
                    order.delivery.address?.line1,
                    order.delivery.address?.city,
                    order.delivery.address?.state,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  {order.delivery.address?.notes ? ` (${order.delivery.address.notes})` : ''}
                </>
              ) : (
                <>
                  <Store size={14} aria-hidden="true" /> Collecting from the workshop
                </>
              )}
            </p>
            {order.customerNotes && (
              <blockquote className={s.quote}>“{order.customerNotes}”</blockquote>
            )}
            {appt && (
              <p className={s.mutedSmall}>
                <MapPin size={14} aria-hidden="true" /> {APPOINTMENT_TYPE_LABELS[appt.type]}:{' '}
                {formatSlot(appt.start)} ({appt.status})
              </p>
            )}
          </section>

          <section className={s.panel} aria-labelledby="it-title">
            <div className={s.panelHead}>
              <h2 id="it-title" className={s.panelTitle}>
                {order.kind === 'market'
                  ? 'Market items'
                  : order.kind === 'mixed'
                    ? 'Garments and Market items'
                    : 'Garments'}
              </h2>
              {tailoredItems(order).length > 0 && (
                <Button
                  size="sm"
                  variant={order.awaitingMeasurements ? 'primary' : 'ghost'}
                  iconLeft={<Ruler size={15} />}
                  onClick={() => setMeasuring(true)}
                >
                  {order.awaitingMeasurements ? 'Record measurements' : 'Re-measure'}
                </Button>
              )}
            </div>
            <ul className={s.items}>
              {order.items.map((i) =>
                i.kind === 'product' ? (
                  <li key={i.id} className={s.item}>
                    <div className={s.itemImg}>
                      <Img src={i.image || undefined} alt="" ratio={4 / 5} sizes="72px" />
                    </div>
                    <div className={s.itemBody}>
                      <p className={s.strong}>
                        {i.name} <span className={s.mutedSmall}>{formatNaira(i.lineTotal)}</span>
                      </p>
                      <p className={s.mutedSmall}>
                        {[
                          i.variantLabel,
                          `${i.qty} ${unitLabel(i.unit, i.qty)}`,
                          i.productSlug && (
                            <PrefetchLink key="l" to={`/admin/market/${i.product}`}>
                              edit product
                            </PrefetchLink>
                          ),
                        ]
                          .filter(Boolean)
                          .reduce((acc, x, k) => (k ? [...acc, ' · ', x] : [x]), [])}
                      </p>
                      {i.sewing ? (
                        <>
                          <p className={s.mutedSmall}>
                            <Scissors size={12} aria-hidden="true" /> Cut {i.qty}{' '}
                            {unitLabel(i.unit, i.qty)}, then sew into{' '}
                            <strong>{i.sewing.styleName}</strong> ·{' '}
                            {formatNaira(i.sewing.price)} sewing
                          </p>
                          {i.sewing.notes && (
                            <p className={s.mutedSmall}>Customer’s note: “{i.sewing.notes}”</p>
                          )}
                          <ItemMeasures i={i} />
                        </>
                      ) : (
                        <p className={s.flagGold}>
                          <Store size={12} aria-hidden="true" /> Market: pick and pack, no
                          measurements
                        </p>
                      )}
                    </div>
                  </li>
                ) : (
                  <li key={i.id} className={s.item}>
                    <div className={s.itemImg}>
                      <Img src={i.styleImage || undefined} alt="" ratio={4 / 5} sizes="72px" />
                    </div>
                    <div className={s.itemBody}>
                      <p className={s.strong}>
                        {i.styleName} {i.qty > 1 && `× ${i.qty}`}{' '}
                        <span className={s.mutedSmall}>{formatNaira(i.lineTotal)}</span>
                      </p>
                      <p className={s.mutedSmall}>
                        {[i.ownFabric ? null : i.fabricName, ...(i.selectionLabels || [])].filter(Boolean).join(' · ')}
                      </p>
                      {i.monogram && <p className={s.mutedSmall}>Monogram “{i.monogram}”</p>}
                      {i.ownFabric && <OwnFabric order={order} i={i} />}
                      <ItemMeasures i={i} />
                    </div>
                  </li>
                )
              )}
            </ul>
          </section>

          <section className={s.panel} aria-labelledby="tl-title">
            <h2 id="tl-title" className={s.panelTitle}>
              Timeline
            </h2>
            <OrderTimeline order={order} />
          </section>

          <section className={s.panel} aria-labelledby="ac-title">
            <h2 id="ac-title" className={s.panelTitle}>
              Activity <span className={s.mutedSmall}>(staff only)</span>
            </h2>
            <p className={s.mutedSmall}>Everything done on this order: who did it, and when.</p>
            <ActivityLog items={order.activity} />
          </section>
        </div>

        <div className={s.sideCol}>
          {order.status !== 'cancelled' && <StatusPanel order={order} />}
          <PaymentsPanel order={order} />
          <AssignPanel order={order} />
          <NotesPanel order={order} />
        </div>
      </div>

      <Drawer
        open={measuring}
        onClose={() => setMeasuring(false)}
        title="Record measurements"
        width={560}
      >
        {measuring && <RecordMeasurements order={order} onClose={() => setMeasuring(false)} />}
      </Drawer>
    </div>
  );
}
