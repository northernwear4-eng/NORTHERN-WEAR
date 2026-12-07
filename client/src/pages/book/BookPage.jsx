import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { m as motion } from 'framer-motion';
import { toast } from 'sonner';
import { CalendarCheck, CalendarPlus, Clock, Home, MapPin, Ruler, Scissors, Shirt } from 'lucide-react';
import { APPOINTMENT_DURATIONS, CUSTOMER_APPOINTMENT_TYPES } from '@northwear/shared/constants';
import { appointmentsApi, qk } from '@/lib/endpoints';
import { appointmentIcs, downloadIcs } from '@/lib/ics';
import { useAuth } from '@/hooks/useAuth';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { Seo } from '@/components/layout/Seo';
import { Button, Input, RadioCards, Textarea } from '@/components/ui';
import { SlotPicker, formatSlot } from '@/components/booking/SlotPicker';
import { ResumeBanner } from '@/components/commerce/ResumeBanner';
import s from './book.module.scss';

const TYPES = [
  { value: 'consultation', icon: Scissors, label: 'Style consultation', description: 'Talk through an occasion, see fabrics in person and settle on a design.' },
  { value: 'measurement', icon: Ruler, label: 'Measurements at the workshop', description: 'Your tailor takes every measurement and saves them to your account.' },
  { value: 'fitting', icon: Shirt, label: 'Fitting', description: 'Try your garment on mid-way so we can adjust before finishing.' },
  { value: 'home_visit', icon: Home, label: 'Home measurement visit', description: 'We come to you anywhere in Kano. Book at least a day ahead.' },
];

const blank = (type) => ({ type, start: null, guest: { name: '', phone: '', email: '' }, address: { line1: '', city: 'Kano', state: 'Kano', notes: '' }, notes: '' });

function Confirmation({ appt, guest, onAnother }) {
  return (
    <motion.div className={s.done} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <span className={s.doneIcon} aria-hidden="true">
        <CalendarCheck size={30} />
      </span>
      <p className={s.eyebrow}>You’re booked</p>
      <h1 className={s.title}>See you {appt.when}</h1>
      <p className={s.lead}>
        {appt.typeLabel}
        {appt.staff?.name ? ` with ${appt.staff.name}` : ''}, {appt.type === 'home_visit' ? `at ${appt.address?.line1}` : `at ${appt.location}`}.{' '}
        {guest?.email || !guest ? 'A confirmation is on its way by email, and we’ll remind you the day before and two hours before.' : 'We’ll call or message you on the number you gave us if anything changes.'}
      </p>
      <div className={s.doneActions}>
        <Button iconLeft={<CalendarPlus size={16} />} onClick={() => downloadIcs(appointmentIcs(appt))}>
          Add to calendar
        </Button>
        {!guest && (
          <Button variant="secondary" to="/account/appointments">
            My appointments
          </Button>
        )}
        <Button variant="ghost" onClick={onAnother}>
          Book another
        </Button>
      </div>
    </motion.div>
  );
}

export default function BookPage() {
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const { isAuthenticated, user } = useAuth();
  const order = params.get('order') || undefined;
  const initialType = CUSTOMER_APPOINTMENT_TYPES.values.includes(params.get('type')) ? params.get('type') : 'consultation';
  const draft = usePersistentDraft('book');
  const [form, setForm] = useState(() => blank(initialType));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState(null);
  const [offerResume, setOfferResume] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (draft.ready && draft.saved?.data?.form && !params.get('type')) setOfferResume(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.ready]);
  useEffect(() => {
    if (touched) draft.save({ form: { ...form, start: null } }); // times go stale; keep the rest
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, touched]);

  const set = (path, value) => {
    setTouched(true);
    setOfferResume(false);
    setForm((f) => {
      const next = structuredClone(f);
      const keys = path.split('.');
      let o = next;
      keys.slice(0, -1).forEach((k) => (o = o[k]));
      o[keys.at(-1)] = value;
      return next;
    });
    setErrors((e) => (e[path] ? { ...e, [path]: null } : e));
  };
  const homeVisit = form.type === 'home_visit';

  function validate() {
    const e = {};
    if (!form.start) e.start = 'Pick a day and time';
    if (!isAuthenticated) {
      if (form.guest.name.trim().length < 2) e['guest.name'] = 'Tell us your name';
      if (form.guest.phone.replace(/\D/g, '').length < 10) e['guest.phone'] = 'Enter a phone number we can reach you on';
    }
    if (homeVisit && form.address.line1.trim().length < 4) e['address.line1'] = 'Enter the address we should visit';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev) {
    ev.preventDefault();
    if (!validate()) {
      toast.error('Please check the highlighted details.');
      return;
    }
    setBusy(true);
    try {
      const appt = await appointmentsApi.create({
        type: form.type,
        start: form.start,
        notes: form.notes || undefined,
        guest: isAuthenticated ? undefined : { ...form.guest, email: form.guest.email || undefined },
        address: homeVisit ? form.address : undefined,
        order,
      });
      draft.clear();
      setBooked({ appt, guest: isAuthenticated ? null : form.guest });
      qc.invalidateQueries({ queryKey: qk.myAppointments });
      if (order) qc.invalidateQueries({ queryKey: qk.order(order) });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      if (e.code === 'SLOT_TAKEN') {
        set('start', null);
        qc.invalidateQueries({ queryKey: ['public', 'slots'] });
        setErrors((x) => ({ ...x, start: e.message }));
      } else if (e.fields) setErrors((x) => ({ ...x, ...e.fields }));
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (booked)
    return (
      <div className={s.page}>
        <Seo title="Booked" noindex />
        <Confirmation
          appt={booked.appt}
          guest={booked.guest}
          onAnother={() => {
            setBooked(null);
            setForm(blank(form.type));
            setTouched(false);
          }}
        />
      </div>
    );

  return (
    <div className={s.page}>
      <Seo title="Book a fitting" description="Book a style consultation, measurements or a fitting at the North Wear workshop in Kano, or a home measurement visit." />
      <header className={s.head}>
        <p className={s.eyebrow}>Visit the workshop</p>
        <h1 className={s.title}>Book a time with your tailor</h1>
        <p className={s.lead}>
          <MapPin size={15} aria-hidden="true" /> 14 Bompai Road, Nassarawa, Kano. All times are Kano time.
        </p>
      </header>

      {offerResume && (
        <ResumeBanner
          savedAt={draft.saved?.savedAt}
          onResume={() => {
            setForm({ ...blank(initialType), ...draft.saved.data.form, start: null });
            setOfferResume(false);
            setTouched(true);
          }}
          onDiscard={() => {
            draft.clear();
            setOfferResume(false);
          }}
        >
          You started a booking earlier.
        </ResumeBanner>
      )}

      <form className={s.form} onSubmit={submit} noValidate>
        <section className={s.block} aria-labelledby="b-what">
          <h2 id="b-what" className={s.blockTitle}>
            <span className={s.num}>1</span> What’s it for?
          </h2>
          <RadioCards
            name="type"
            legend="Appointment type"
            hideLegend
            columns={2}
            value={form.type}
            onChange={(v) => {
              set('type', v);
              set('start', null);
            }}
            options={TYPES.map((t) => ({ value: t.value, label: t.label, description: t.description, meta: `${APPOINTMENT_DURATIONS[t.value]} min` }))}
          />
        </section>

        <section className={s.block} aria-labelledby="b-when">
          <h2 id="b-when" className={s.blockTitle}>
            <span className={s.num}>2</span> When suits you?
          </h2>
          <SlotPicker type={form.type} value={form.start} onChange={(iso) => set('start', iso)} error={errors.start} />
        </section>

        <section className={s.block} aria-labelledby="b-who">
          <h2 id="b-who" className={s.blockTitle}>
            <span className={s.num}>3</span> {isAuthenticated ? 'Anything we should know?' : 'Your details'}
          </h2>
          {isAuthenticated ? (
            <p className={s.lead}>
              Booking as <strong>{user?.name}</strong>. We’ll confirm by email{user?.phone ? ` and call ${user.phone} if anything changes` : ''}.
            </p>
          ) : (
            <div className={s.fields}>
              <div className={s.grid2}>
                <Input label="Your name" autoComplete="name" value={form.guest.name} onChange={(e) => set('guest.name', e.target.value)} error={errors['guest.name']} required />
                <Input label="Phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" value={form.guest.phone} onChange={(e) => set('guest.phone', e.target.value)} error={errors['guest.phone']} required />
              </div>
              <Input label="Email" type="email" autoComplete="email" optional value={form.guest.email} onChange={(e) => set('guest.email', e.target.value)} error={errors['guest.email']} hint="Add it for a confirmation and reminders. No account needed." />
            </div>
          )}
          {homeVisit && (
            <div className={s.fields}>
              <Input label="Address in Kano" autoComplete="street-address" value={form.address.line1} onChange={(e) => set('address.line1', e.target.value)} error={errors['address.line1']} required />
              <Input label="Directions" optional value={form.address.notes} onChange={(e) => set('address.notes', e.target.value)} placeholder="Near the Total filling station, green gate" />
            </div>
          )}
          <Textarea label="Notes for your tailor" optional rows={3} maxLength={500} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="It’s for a wedding in March; I’m thinking of a white agbada." />
        </section>

        <div className={s.submit}>
          <Button type="submit" size="lg" loading={busy} iconLeft={<CalendarCheck size={18} />} fullWidth>
            {form.start ? `Book ${formatSlot(form.start)}` : 'Book this time'}
          </Button>
          <p className={s.small}>
            <Clock size={13} aria-hidden="true" /> Free to book and free to cancel. Plans change; just let us know.
          </p>
        </div>
      </form>
    </div>
  );
}
