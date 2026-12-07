import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import { CalendarDays, ChevronLeft, ChevronRight, List, Mail, MapPin, Phone, Plus } from 'lucide-react';
import { APPOINTMENT_STATUS, APPOINTMENT_STATUS_LABELS, APPOINTMENT_TYPES, APPOINTMENT_TYPE_LABELS, CUSTOMER_APPOINTMENT_TYPES } from '@northwear/shared/constants';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, Drawer, EmptyState, Input, Select, Skeleton, Table, Textarea } from '@/components/ui';
import s from './commerce.module.scss';

/* All dates are Kano dates (UTC+1, no DST). */
const TZ = 'Africa/Lagos';
const kanoDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(d));
const kanoTime = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(d));
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const mondayOf = (day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
const fmtDay = (day, opts) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opts }).format(new Date(`${day}T00:00:00Z`));
const toIso = (day, time) => `${day}T${time}:00+01:00`;
const TONE = { confirmed: 'success', pending: 'gold', completed: 'neutral', cancelled: 'outline', no_show: 'outline' };

function useStaff() {
  return useQuery({ queryKey: qk.adminStaff, queryFn: adminCommerceApi.staff, staleTime: 5 * 60_000 });
}

function EditAppointment({ appt, onClose }) {
  const qc = useQueryClient();
  const { data: staff = [] } = useStaff();
  const [form, setForm] = useState({ status: appt.status, staff: appt.staff?.id || '', day: kanoDay(appt.start), time: kanoTime(appt.start), notes: appt.notes || '' });
  const [error, setError] = useState(null);
  const save = useMutation({
    mutationFn: () => {
      const body = {};
      if (form.status !== appt.status) body.status = form.status;
      if (form.staff !== (appt.staff?.id || '')) body.staff = form.staff || null;
      const start = toIso(form.day, form.time);
      if (new Date(start).getTime() !== new Date(appt.start).getTime()) body.start = start;
      if (form.notes !== (appt.notes || '')) body.notes = form.notes;
      if (!Object.keys(body).length) return Promise.resolve(null);
      return adminCommerceApi.updateAppointment(appt.id, body);
    },
    onSuccess: (r) => {
      if (r) {
        qc.invalidateQueries({ queryKey: ['admin', 'appointments'] });
        qc.invalidateQueries({ queryKey: qk.adminCommerceStats });
        toast.success('Booking updated', { description: r.start !== appt.start ? 'The customer has been sent the new time.' : undefined });
      }
      onClose();
    },
    onError: (e) => setError(e.fields?.staff || e.message),
  });
  const c = appt.customer;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className={s.drawerBody}>
      <div>
        <p className={s.sectionLabel}>{APPOINTMENT_TYPE_LABELS[appt.type]}</p>
        <p className={s.panelTitle}>
          {c?.name} {c?.guest && <Badge tone="outline">Guest</Badge>}
        </p>
        <p className={s.contact}>
          {c?.phone && (
            <a href={`tel:${c.phone}`}>
              <Phone size={14} aria-hidden="true" /> {c.phone}
            </a>
          )}
          {c?.email && (
            <a href={`mailto:${c.email}`}>
              <Mail size={14} aria-hidden="true" /> {c.email}
            </a>
          )}
        </p>
        {appt.address && (
          <p className={s.mutedSmall}>
            <MapPin size={14} aria-hidden="true" /> {[appt.address.line1, appt.address.city].filter(Boolean).join(', ')}
            {appt.address.notes ? ` (${appt.address.notes})` : ''}
          </p>
        )}
        {appt.order && (
          <p className={s.mutedSmall}>
            For order <PrefetchLink to={`/admin/orders/${appt.order.id}`}>{appt.order.orderNo}</PrefetchLink>
          </p>
        )}
      </div>
      <Select label="Status" value={form.status} onChange={set('status')} options={APPOINTMENT_STATUS.values.map((v) => ({ value: v, label: APPOINTMENT_STATUS_LABELS[v] }))} />
      <Select label="With" value={form.staff} onChange={set('staff')} placeholder="Whoever is free" options={staff.map((st) => ({ value: st.id, label: `${st.name} · ${st.title}` }))} error={error && form.staff ? error : undefined} />
      <div className={s.twoCol}>
        <Input label="Day" type="date" value={form.day} onChange={set('day')} />
        <Input label="Time" type="time" step="900" value={form.time} onChange={set('time')} hint="Kano time" />
      </div>
      <Textarea label="Notes" optional rows={3} value={form.notes} onChange={set('notes')} />
      {error && (
        <p className={s.mutedSmall} role="alert" style={{ color: 'var(--color-danger)' }}>
          {error}
        </p>
      )}
      <div className={s.drawerActions}>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
        <Button loading={save.isPending} onClick={() => save.mutate()}>
          Save changes
        </Button>
      </div>
    </div>
  );
}

function NewAppointment({ day, onClose }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ type: 'consultation', day, time: '10:00', name: '', phone: '', email: '', line1: '', notes: '' });
  const [errors, setErrors] = useState({});
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const create = useMutation({
    mutationFn: () =>
      adminCommerceApi.createAppointment({
        type: form.type,
        start: toIso(form.day, form.time),
        guest: { name: form.name, phone: form.phone, email: form.email || undefined },
        address: form.type === 'home_visit' ? { line1: form.line1, city: 'Kano', state: 'Kano' } : undefined,
        notes: form.notes || undefined,
      }),
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ['admin', 'appointments'] });
      qc.invalidateQueries({ queryKey: qk.adminCommerceStats });
      toast.success(`Booked ${a.when}`, { description: a.staff?.name ? `With ${a.staff.name}.` : undefined });
      onClose();
    },
    onError: (e) => {
      setErrors(e.fields || {});
      toast.error(e.message);
    },
  });
  return (
    <div className={s.drawerBody}>
      {/* Interviews and practical tests are booked from the applicant, in Applicants. */}
      <Select label="What for" value={form.type} onChange={set('type')} options={CUSTOMER_APPOINTMENT_TYPES.values.map((v) => ({ value: v, label: APPOINTMENT_TYPE_LABELS[v] }))} />
      <div className={s.twoCol}>
        <Input label="Day" type="date" value={form.day} onChange={set('day')} error={errors.start} />
        <Input label="Time" type="time" step="900" value={form.time} onChange={set('time')} hint="Kano time" />
      </div>
      <Input label="Customer name" value={form.name} onChange={set('name')} error={errors['guest.name']} required />
      <div className={s.twoCol}>
        <Input label="Phone" type="tel" value={form.phone} onChange={set('phone')} error={errors['guest.phone']} required />
        <Input label="Email" type="email" optional value={form.email} onChange={set('email')} error={errors['guest.email']} />
      </div>
      {form.type === 'home_visit' && <Input label="Address in Kano" value={form.line1} onChange={set('line1')} error={errors['address.line1']} required />}
      <Textarea label="Notes" optional rows={2} value={form.notes} onChange={set('notes')} />
      <div className={s.drawerActions}>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button loading={create.isPending} onClick={() => create.mutate()}>
          Book
        </Button>
      </div>
    </div>
  );
}

export default function AppointmentsAdminPage() {
  const [params, setParams] = useSearchParams();
  const today = kanoDay();
  const week = mondayOf(params.get('week') || today);
  const view = params.get('view') || 'week';
  const staffFilter = params.get('staff') || '';
  const typeFilter = params.get('type') || '';
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const { data: staff = [] } = useStaff();

  const query = { from: week, to: addDays(week, 6), staff: staffFilter || undefined, type: typeFilter || undefined };
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminAppointments(query), queryFn: () => adminCommerceApi.appointments(query), placeholderData: keepPreviousData });
  const list = useMemo(() => data?.data || [], [data]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const byDay = useMemo(() => {
    const m = Object.fromEntries(days.map((d) => [d, []]));
    for (const a of list) m[kanoDay(a.start)]?.push(a);
    return m;
  }, [list, week]); // eslint-disable-line react-hooks/exhaustive-deps

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: true });
  };

  const columns = [
    { key: 'start', header: 'When', cell: (a) => a.when },
    { key: 'customer', header: 'Customer', cell: (a) => <span className={s.stack}><span>{a.customer?.name}</span><span className={s.mutedSmall}>{a.customer?.phone}</span></span> },
    { key: 'type', header: 'For', cell: (a) => a.typeLabel },
    { key: 'staff', header: 'With', hideable: true, cell: (a) => a.staff?.name || <span className={s.mutedSmall}>Unassigned</span> },
    { key: 'status', header: 'Status', cell: (a) => <Badge tone={TONE[a.status]}>{APPOINTMENT_STATUS_LABELS[a.status]}</Badge> },
    { key: 'order', header: 'Order', hideable: true, cell: (a) => a.order?.orderNo || '–' },
  ];

  return (
    <div className={s.page}>
      <Seo title="Appointments" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Commerce</p>
          <h1 className={s.title}>Appointments</h1>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setCreating(true)}>
          New booking
        </Button>
      </header>

      <div className={s.calTools}>
        <Button size="sm" variant="secondary" aria-label="Previous week" onClick={() => setParam('week', addDays(week, -7))}>
          <ChevronLeft size={16} />
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setParam('week', '')}>
          This week
        </Button>
        <Button size="sm" variant="secondary" aria-label="Next week" onClick={() => setParam('week', addDays(week, 7))}>
          <ChevronRight size={16} />
        </Button>
        <p className={s.calRange} aria-live="polite">
          {fmtDay(week, { day: 'numeric', month: 'short' })} – {fmtDay(addDays(week, 6), { day: 'numeric', month: 'short', year: 'numeric' })}
        </p>
        <span style={{ flex: 1 }} />
        <Select aria-label="Filter by tailor" value={staffFilter} onChange={(e) => setParam('staff', e.target.value)} placeholder="Everyone" options={staff.map((st) => ({ value: st.id, label: st.name }))} />
        <Select aria-label="Filter by type" value={typeFilter} onChange={(e) => setParam('type', e.target.value)} placeholder="All types" options={APPOINTMENT_TYPES.values.map((v) => ({ value: v, label: APPOINTMENT_TYPE_LABELS[v] }))} />
        <div className={s.viewToggle} role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'week'} onClick={() => setParam('view', '')}>
            <CalendarDays size={16} aria-hidden="true" /> Week
          </button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setParam('view', 'list')}>
            <List size={16} aria-hidden="true" /> List
          </button>
        </div>
      </div>

      {isError ? (
        <EmptyState title="Couldn’t load bookings" action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : view === 'list' ? (
        <Table caption="Appointments" columns={columns} rows={list} loading={isLoading} onRowClick={setEditing} storageKey="admin-appointments" empty={<EmptyState compact title="Nothing booked this week" />} />
      ) : (
        <>
          <div className={s.week}>
            {days.map((d) => (
              <section key={d} className={clsx(s.day, d === today && s.dayToday)} aria-label={fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' })}>
                <div className={s.dayHead}>
                  <span>{fmtDay(d, { weekday: 'short' })}</span>
                  <strong>{fmtDay(d, { day: 'numeric' })}</strong>
                </div>
                {isLoading ? (
                  <Skeleton height={56} radius={8} />
                ) : (
                  byDay[d].map((a) => (
                    <button key={a.id} type="button" className={s.event} data-type={a.type} data-status={a.status} onClick={() => setEditing(a)}>
                      <span className={s.eventTime}>
                        {kanoTime(a.start)}–{kanoTime(a.end)}
                      </span>
                      <span className={s.eventWho}>{a.customer?.name}</span>
                      <span className={s.mutedSmall}>
                        {a.typeLabel}
                        {a.staff?.name ? ` · ${a.staff.name.split(' ')[0]}` : ''}
                        {a.status === 'pending' ? ' · to confirm' : ''}
                      </span>
                    </button>
                  ))
                )}
              </section>
            ))}
          </div>
          <p className={s.legend} aria-hidden="true">
            <span>
              <i /> Workshop
            </span>
            <span>
              <i style={{ background: 'var(--color-gold)' }} /> Home visit
            </span>
            <span>
              <i style={{ background: '#6b5ca5' }} /> Fitting
            </span>
            <span>Dashed: waiting to confirm</span>
          </p>
        </>
      )}

      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing ? editing.when : 'Booking'} width={440}>
        {editing && <EditAppointment key={editing.id} appt={editing} onClose={() => setEditing(null)} />}
      </Drawer>
      <Drawer open={creating} onClose={() => setCreating(false)} title="New booking" width={440}>
        {creating && <NewAppointment day={week <= today && today <= addDays(week, 6) ? today : week} onClose={() => setCreating(false)} />}
      </Drawer>
    </div>
  );
}
