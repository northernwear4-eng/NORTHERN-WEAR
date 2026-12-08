import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, m as motion } from 'framer-motion';
import clsx from 'clsx';
import { Check, ChevronDown, Lock, MapPin, ShoppingBag, Store, Truck } from 'lucide-react';
import { toast } from 'sonner';
import {
  computeOrderTotals,
  deliveryFeeFor,
  depositAllowed,
  isTailored,
} from '@northwear/shared/pricing';
import { NIGERIAN_STATES } from '@northwear/shared/constants';
import { contactSchema, addressSchema } from '@northwear/shared/schemas';
import { checkoutApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { preloadPaystack } from '@/lib/paystack';
import { useAuth, useRequireAuth } from '@/hooks/useAuth';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { Seo } from '@/components/layout/Seo';
import { Button, Input, Select, Textarea, RadioCards, EmptyState, Skeleton } from '@/components/ui';
import { CartLine } from '@/components/commerce/CartLine';
import { ResumeBanner } from '@/components/commerce/ResumeBanner';
import { usePayment } from '@/components/commerce/usePayment';
import { MeasurementChoice } from '@/components/measure/MeasurementChoice';
import { SlotPicker, formatSlot } from '@/components/booking/SlotPicker';
import s from './checkout.module.scss';

/** Every step. Market-only bags skip measurements and the payment plan (Market goods are paid in full). */
const SECTIONS = [
  { id: 'contact', title: 'Contact' },
  { id: 'delivery', title: 'Pickup or delivery' },
  { id: 'measurements', title: 'Measurements' },
  { id: 'plan', title: 'How you’d like to pay' },
  { id: 'review', title: 'Review and pay' },
];

/** Zod issues → { 'contact.name': 'message' } */
const issuesToFields = (error, prefix) =>
  Object.fromEntries(error.issues.map((i) => [[prefix, ...i.path].join('.'), i.message]));

function blankForm(info) {
  const defaultProfile = info.profiles.find((p) => p.isDefault) || info.profiles[0];
  const measurements = {};
  for (const item of info.cart.items.filter(isTailored)) {
    const own =
      item.measurementProfile && info.profiles.some((p) => p.id === item.measurementProfile.id)
        ? item.measurementProfile.id
        : null;
    measurements[item.id] =
      own || defaultProfile ? { mode: 'profile', profile: own || defaultProfile.id } : null;
  }
  return {
    contact: { ...info.contact },
    delivery: {
      method: info.lastDelivery ? 'delivery' : 'pickup',
      address: {
        line1: '',
        city: 'Kano',
        state: 'Kano',
        notes: '',
        ...(info.lastDelivery?.address || {}),
      },
    },
    measurements,
    visit: { type: 'measurement', start: null },
    paymentPlan: 'full',
    notes: '',
  };
}

function SignInGate() {
  const requireAuth = useRequireAuth();
  useEffect(() => {
    requireAuth(() => {}, {
      reason: 'Sign in or create an account to check out. Your bag is saved and comes with you.',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={s.page}>
      <EmptyState
        icon={<Lock />}
        title="Sign in to check out"
        description="We need an account to send you order updates, keep your measurements and let you track every stage. Your bag is waiting."
        action={
          <Button
            onClick={() =>
              requireAuth(() => {}, { reason: 'Sign in to check out. Your bag comes with you.' })
            }
          >
            Sign in or create an account
          </Button>
        }
      />
    </div>
  );
}

function CheckoutSkeleton() {
  return (
    <div className={s.page} aria-busy="true" aria-label="Loading checkout">
      <div className={s.layout}>
        <div style={{ display: 'grid', gap: 16 }}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={i === 0 ? 220 : 64} radius={12} />
          ))}
        </div>
        <Skeleton height={360} radius={12} />
      </div>
    </div>
  );
}

function Section({ index, open, done, title, summary, onEdit, children }) {
  const ref = useRef(null);
  const mounted = useRef(false);
  const reduced = usePrefersReducedMotion();
  // When a section opens (not on first paint), bring it into view and move
  // keyboard and screen-reader focus to its heading.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!open) return;
    ref.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    ref.current?.querySelector('h2')?.focus({ preventScroll: true });
  }, [open, reduced]);
  return (
    <section
      ref={ref}
      className={clsx(s.section, open && s.sectionOpen, done && !open && s.sectionDone)}
      aria-labelledby={`sec-${index}`}
    >
      <header className={s.sectionHead}>
        <span className={s.num} aria-hidden="true">
          {done && !open ? <Check size={14} strokeWidth={3} /> : index + 1}
        </span>
        <div className={s.sectionTitleWrap}>
          <h2 id={`sec-${index}`} className={s.sectionTitle} tabIndex={-1}>
            {title}
          </h2>
          {!open && done && summary && <p className={s.summary}>{summary}</p>}
        </div>
        {!open && done && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onEdit}
            aria-label={`Change ${title.toLowerCase()}`}
          >
            Change
          </Button>
        )}
      </header>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className={s.sectionBody}
            initial={reduced ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div className={s.sectionInner}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Totals({ totals, plan, depositPct }) {
  return (
    <dl className={s.totals}>
      <div>
        <dt>Subtotal</dt>
        <dd>{formatNaira(totals.subtotal)}</dd>
      </div>
      <div>
        <dt>Delivery</dt>
        <dd>{totals.deliveryFee ? formatNaira(totals.deliveryFee) : 'Free'}</dd>
      </div>
      <div className={s.grand}>
        <dt>Total</dt>
        <dd>{formatNaira(totals.total)}</dd>
      </div>
      {plan === 'deposit' && (
        <>
          <div className={s.due}>
            <dt>Due today ({depositPct}%)</dt>
            <dd>{formatNaira(totals.dueNow)}</dd>
          </div>
          <div>
            <dt>When it’s ready</dt>
            <dd>{formatNaira(totals.balance)}</dd>
          </div>
        </>
      )}
    </dl>
  );
}

function Checkout({ info }) {
  const qc = useQueryClient();
  const draft = usePersistentDraft('checkout');
  const [form, setForm] = useState(() => blankForm(info));
  const [open, setOpen] = useState(0);
  const [done, setDone] = useState(() => new Set());
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [offerResume, setOfferResume] = useState(false);
  const [paying, setPaying] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const { pay, sheet } = usePayment({ onPaid: () => draft.clear() });

  const items = info.cart.items;
  const live = items.filter((i) => i.available !== false);
  const tailored = items.filter(isTailored);
  // Market goods (cloth included, even when we sew it) are always paid in full.
  const hasMarket = items.some((i) => i.kind === 'product');
  const canDeposit = depositAllowed(live);
  const sections = SECTIONS.filter(
    (x) => (x.id !== 'measurements' || tailored.length) && (x.id !== 'plan' || canDeposit)
  );
  /** Where a step sits in this bag's checkout, or -1 when it's skipped. */
  const at = (id) => sections.findIndex((x) => x.id === id);
  const profiles = info.profiles;
  const anyVisit = Object.values(form.measurements).some((m) => m?.mode === 'visit');
  const totals = useMemo(
    () =>
      computeOrderTotals({
        items: live,
        delivery: form.delivery,
        paymentPlan: form.paymentPlan,
        depositPct: info.cart.depositPct,
        deliveryRules: info.cart.deliveryRules,
      }),
    [live, form.delivery, form.paymentPlan, info.cart]
  );

  // Offer the autosaved checkout if it was for this same bag.
  useEffect(() => {
    const d = draft.saved?.data;
    if (!draft.ready || !d?.form) return;
    const sameBag = tailored.every((i) => i.id in (d.form.measurements || {}));
    setOfferResume(sameBag);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.ready]);
  useEffect(() => {
    if (touched) draft.save({ form, open, done: [...done] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, open, done, touched]);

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
  const err = (path) => errors[path] || undefined;

  /** Validates one section; returns true when it's good. */
  function check(id) {
    let fields = {};
    if (id === 'contact') {
      const r = contactSchema.safeParse(form.contact);
      if (!r.success) fields = issuesToFields(r.error, 'contact');
    }
    if (id === 'delivery' && form.delivery.method === 'delivery') {
      const r = addressSchema.safeParse(form.delivery.address);
      if (!r.success) fields = issuesToFields(r.error, 'delivery.address');
    }
    if (id === 'measurements') {
      tailored.forEach((i) => {
        if (!form.measurements[i.id])
          fields[`measurements.${i.id}`] = 'Choose how we get the measurements';
      });
      if (anyVisit && !form.visit.start) fields['visit.start'] = 'Pick a time for your visit';
      if (anyVisit && form.visit.type === 'home_visit' && form.delivery.method !== 'delivery')
        fields['visit.type'] =
          'Home visits need your address: choose delivery, or come to the workshop';
    }
    setErrors((e) => ({ ...e, ...fields }));
    return Object.keys(fields).length === 0;
  }

  const advance = (i) => {
    if (!check(sections[i].id)) return;
    setDone((d) => new Set(d).add(i));
    setOpen(i + 1);
    setTouched(true);
  };

  async function placeOrder() {
    for (let i = 0; i < sections.length - 1; i += 1) {
      if (!check(sections[i].id)) {
        setOpen(i);
        toast.error('Please check the highlighted details.');
        return;
      }
    }
    setPaying(true);
    try {
      const init = await checkoutApi.start({
        contact: form.contact,
        delivery: form.delivery.method === 'delivery' ? form.delivery : { method: 'pickup' },
        measurements: tailored.map((i) => ({
          itemId: i.id,
          mode: form.measurements[i.id].mode,
          profile: form.measurements[i.id].profile,
        })),
        visit: anyVisit ? form.visit : undefined,
        paymentPlan: canDeposit ? form.paymentPlan : 'full',
        notes: form.notes || undefined,
        expectedTotal: totals.total,
      });
      await pay(init);
    } catch (e) {
      if (e.code === 'PRICE_CHANGED' || e.code === 'CART_CHANGED') {
        await qc.invalidateQueries({ queryKey: qk.checkout });
        toast(e.message);
      } else if (e.code === 'SLOT_TAKEN') {
        setErrors((x) => ({ ...x, 'visit.start': e.message }));
        qc.invalidateQueries({ queryKey: ['public', 'slots'] });
        setOpen(at('measurements'));
        toast.error(e.message);
      } else if (e.fields) {
        setErrors((x) => ({ ...x, ...e.fields }));
        toast.error(e.message);
      } else {
        toast.error(e.message);
      }
    } finally {
      setPaying(false);
    }
  }

  const sectionSummary = {
    contact: `${form.contact.name} · ${form.contact.phone}`,
    delivery:
      form.delivery.method === 'pickup'
        ? 'Pickup at the workshop, Kano'
        : `${form.delivery.address.line1}, ${form.delivery.address.city}, ${form.delivery.address.state}`,
    measurements: tailored
      .map((i) => {
        const m = form.measurements[i.id];
        if (!m) return null;
        if (m.mode === 'later') return 'later';
        if (m.mode === 'visit') return `visit ${formatSlot(form.visit.start)}`;
        return profiles.find((p) => p.id === m.profile)?.label;
      })
      .filter(Boolean)
      .join(' · '),
    plan:
      form.paymentPlan === 'deposit'
        ? `${info.cart.depositPct}% deposit today, ${formatNaira(totals.balance)} when it’s ready`
        : 'Pay in full',
  };

  const homeVisitOk = form.delivery.method === 'delivery' && form.delivery.address.state === 'Kano';
  const last = open === sections.length - 1;
  /** Props every step shares, from its id. */
  const step = (id) => {
    const i = at(id);
    return {
      index: i,
      title: sections[i].title,
      open: open === i,
      done: done.has(i),
      summary: sectionSummary[id],
      onEdit: () => setOpen(i),
    };
  };

  return (
    <div className={s.page}>
      <header className={s.head}>
        <p className={s.eyebrow}>Checkout</p>
        <h1 className={s.title}>Almost there</h1>
      </header>

      {offerResume && (
        <ResumeBanner
          savedAt={draft.saved?.savedAt}
          onResume={() => {
            const d = draft.saved.data;
            setForm((f) => ({ ...f, ...d.form }));
            setOpen(d.open ?? 0);
            setDone(new Set(d.done || []));
            setOfferResume(false);
            setTouched(true);
          }}
          onDiscard={() => {
            draft.clear();
            setOfferResume(false);
          }}
        >
          You were part-way through checkout.
        </ResumeBanner>
      )}

      <div className={s.layout}>
        <div className={s.sections}>
          <Section {...step('contact')}>
            <div className={s.grid2}>
              <Input
                label="Full name"
                autoComplete="name"
                value={form.contact.name}
                onChange={(e) => set('contact.name', e.target.value)}
                onBlur={() => form.contact.name && check('contact')}
                error={err('contact.name')}
                required
              />
              <Input
                label="Phone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="0803 123 4567"
                value={form.contact.phone}
                onChange={(e) => set('contact.phone', e.target.value)}
                error={err('contact.phone')}
                hint="For your tailor and delivery. Nigerian numbers or +country code."
                required
              />
            </div>
            <Input
              label="Email"
              type="email"
              autoComplete="email"
              value={form.contact.email}
              onChange={(e) => set('contact.email', e.target.value)}
              error={err('contact.email')}
              hint="Receipts and stage-by-stage updates go here."
              required
            />
            <Button onClick={() => advance(at('contact'))} className={s.cont}>
              Continue
            </Button>
          </Section>

          <Section {...step('delivery')}>
            <RadioCards
              name="delivery"
              legend="Pickup or delivery"
              hideLegend
              value={form.delivery.method}
              onChange={(v) => set('delivery.method', v)}
              options={[
                {
                  value: 'pickup',
                  label: 'Collect from the workshop',
                  description: tailored.length
                    ? 'Bompai, Kano. Try it on before you take it home.'
                    : 'Bompai, Kano. Ready to collect in about two days.',
                  meta: 'Free',
                },
                {
                  value: 'delivery',
                  label: 'Deliver to me',
                  description: `Anywhere in Nigeria. ${info.cart.deliveryRules?.freeOver ? `Free over ${formatNaira(info.cart.deliveryRules.freeOver)}.` : ''}`,
                  meta: `${formatNaira(info.cart.deliveryRules?.local)} in Kano · ${formatNaira(info.cart.deliveryRules?.nationwide)} elsewhere`,
                },
              ]}
            />
            {form.delivery.method === 'pickup' ? (
              <p className={s.aside}>
                <Store size={16} aria-hidden="true" /> We’re open Monday to Thursday 9–6, Friday
                after Jumu’ah 2:30–6, Saturday 10–4.
              </p>
            ) : (
              <div className={s.address}>
                <Input
                  label="Street address"
                  autoComplete="street-address"
                  value={form.delivery.address.line1}
                  onChange={(e) => set('delivery.address.line1', e.target.value)}
                  error={err('delivery.address.line1')}
                  required
                />
                <div className={s.grid2}>
                  <Input
                    label="Town or city"
                    autoComplete="address-level2"
                    value={form.delivery.address.city}
                    onChange={(e) => set('delivery.address.city', e.target.value)}
                    error={err('delivery.address.city')}
                    required
                  />
                  <Select
                    label="State"
                    value={form.delivery.address.state}
                    onChange={(e) => set('delivery.address.state', e.target.value)}
                    error={err('delivery.address.state')}
                    options={NIGERIAN_STATES.map((st) => ({ value: st, label: st }))}
                    required
                  />
                </div>
                <Input
                  label="Directions for the rider"
                  optional
                  value={form.delivery.address.notes}
                  onChange={(e) => set('delivery.address.notes', e.target.value)}
                  placeholder="Opposite the mosque, blue gate"
                />
                <p className={s.aside}>
                  <Truck size={16} aria-hidden="true" /> Delivery:{' '}
                  {deliveryFeeFor(form.delivery, totals.subtotal, info.cart.deliveryRules)
                    ? formatNaira(totals.deliveryFee)
                    : 'free'}
                </p>
              </div>
            )}
            <Button onClick={() => advance(at('delivery'))} className={s.cont}>
              Continue
            </Button>
          </Section>

          {at('measurements') >= 0 && (
            <Section {...step('measurements')}>
              <p className={s.lead}>
                Your tailor checks every measurement before cutting. Use a saved profile, add one
                now, or let us take them.
                {tailored.length < items.length && ' Market items are ready-made and need none.'}
              </p>
              <ul className={s.measureList}>
                {tailored.map((item) => (
                  <li key={item.id}>
                    <p className={s.measureFor}>
                      {item.sewing ? (
                        <>
                          For: <strong>{item.sewing.style?.name || 'Your garment'}</strong>, sewn
                          from {item.product?.name}
                        </>
                      ) : (
                        <>
                          For: <strong>{item.style?.name}</strong>
                          {item.qty > 1 ? ` × ${item.qty}` : ''}
                        </>
                      )}
                    </p>
                    <MeasurementChoice
                      name={`m-${item.id}`}
                      profiles={profiles}
                      value={form.measurements[item.id]}
                      error={err(`measurements.${item.id}`)}
                      onChange={(v) => {
                        if (v.created) qc.invalidateQueries({ queryKey: qk.checkout });
                        set(`measurements.${item.id}`, { mode: v.mode, profile: v.profile });
                      }}
                    />
                  </li>
                ))}
              </ul>
              {anyVisit && (
                <div className={s.visit}>
                  <h3 className={s.subTitle}>Your measurement visit</h3>
                  <RadioCards
                    name="visit-type"
                    legend="Where"
                    hideLegend
                    value={form.visit.type}
                    onChange={(v) => {
                      set('visit.type', v);
                      set('visit.start', null);
                    }}
                    error={err('visit.type')}
                    options={[
                      {
                        value: 'measurement',
                        label: 'At the workshop',
                        description: '30 minutes. See fabrics while you’re here.',
                      },
                      {
                        value: 'home_visit',
                        label: 'At my home in Kano',
                        description: homeVisitOk
                          ? '90 minutes, a day’s notice.'
                          : 'Choose delivery to a Kano address first.',
                        disabled: !homeVisitOk,
                      },
                    ]}
                  />
                  <SlotPicker
                    type={form.visit.type}
                    value={form.visit.start}
                    onChange={(iso) => set('visit.start', iso)}
                    error={err('visit.start')}
                  />
                </div>
              )}
              <Button onClick={() => advance(at('measurements'))} className={s.cont}>
                Continue
              </Button>
            </Section>
          )}

          {at('plan') >= 0 && (
            <Section {...step('plan')}>
              <RadioCards
                name="plan"
                legend="Payment plan"
                hideLegend
                value={form.paymentPlan}
                onChange={(v) => set('paymentPlan', v)}
                options={[
                  {
                    value: 'full',
                    label: 'Pay in full',
                    description: 'Nothing more to pay when you collect.',
                    meta: formatNaira(
                      computeOrderTotals({
                        items: live,
                        delivery: form.delivery,
                        paymentPlan: 'full',
                        depositPct: info.cart.depositPct,
                        deliveryRules: info.cart.deliveryRules,
                      }).dueNow
                    ),
                  },
                  {
                    value: 'deposit',
                    label: `Pay a ${info.cart.depositPct}% deposit`,
                    description:
                      hasMarket
                        ? 'The deposit covers the tailoring and sewing; Market goods and cloth are paid in full today. The balance is due when your garment is ready.'
                        : 'The balance is due when your garment is ready. Pay it online or at the counter.',
                    meta: `${formatNaira(computeOrderTotals({ items: live, delivery: form.delivery, paymentPlan: 'deposit', depositPct: info.cart.depositPct, deliveryRules: info.cart.deliveryRules }).dueNow)} today`,
                  },
                ]}
              />
              <Button
                onClick={() => advance(at('plan'))}
                className={s.cont}
                onMouseEnter={preloadPaystack}
              >
                Continue
              </Button>
            </Section>
          )}

          <Section {...step('review')} done={false}>
            <dl className={s.reviewList}>
              {sections.slice(0, -1).map(({ id: k, title }, i) => (
                <div key={k}>
                  <dt>{title}</dt>
                  <dd>{sectionSummary[k] || '—'}</dd>
                  <dd>
                    <button type="button" className={s.linkBtn} onClick={() => setOpen(i)}>
                      Change
                    </button>
                  </dd>
                </div>
              ))}
            </dl>
            {!canDeposit && (
              <p className={s.lead}>
                Market items are paid in full. We pack them within two days and let you know when
                they’re on their way.
              </p>
            )}
            <Textarea
              label={
                tailored.length ? 'Anything else for your tailor?' : 'Anything we should know?'
              }
              optional
              rows={3}
              maxLength={500}
              value={form.notes}
              onChange={(e) => set('notes', e.target.value)}
              placeholder={
                tailored.length
                  ? 'It’s for my brother’s wedding on the 14th.'
                  : 'Please call when the rider is close.'
              }
            />
            <Button
              size="lg"
              fullWidth
              iconLeft={<Lock size={16} />}
              loading={paying}
              onClick={placeOrder}
              onMouseEnter={preloadPaystack}
              onFocus={preloadPaystack}
              className={s.payDesktop}
            >
              Pay {formatNaira(totals.dueNow)}
            </Button>
            <p className={s.secure}>
              <Lock size={13} aria-hidden="true" /> Payments are handled by Paystack. We never see
              your card details. Your order is confirmed the moment Paystack confirms the payment to
              us.
            </p>
          </Section>
        </div>

        <aside className={s.aside2} aria-label="Order summary">
          <button
            type="button"
            className={s.summaryToggle}
            aria-expanded={summaryOpen}
            aria-controls="order-summary"
            onClick={() => setSummaryOpen((v) => !v)}
          >
            <ShoppingBag size={16} aria-hidden="true" />
            <span>{summaryOpen ? 'Hide' : 'Show'} order summary</span>
            <ChevronDown size={16} aria-hidden="true" className={s.chev} />
            <strong>{formatNaira(totals.total)}</strong>
          </button>
          <div id="order-summary" className={clsx(s.summaryCard, summaryOpen && s.summaryShown)}>
            <h2 className={s.summaryTitle}>
              <ShoppingBag size={18} aria-hidden="true" /> Your order
            </h2>
            <ul className={s.lines}>
              {items.map((item) => (
                <CartLine key={item.id} item={item} compact />
              ))}
            </ul>
            <Totals totals={totals} plan={form.paymentPlan} depositPct={info.cart.depositPct} />
            {form.delivery.method === 'pickup' && (
              <p className={s.pickupNote}>
                <MapPin size={14} aria-hidden="true" /> Pickup: 14 Bompai Road, Kano
              </p>
            )}
          </div>
        </aside>
      </div>

      <div className={s.sticky} data-sticky-cta>
        <div>
          <p className={s.stickyLabel}>{form.paymentPlan === 'deposit' ? 'Due today' : 'Total'}</p>
          <p className={s.stickyPrice}>{formatNaira(totals.dueNow)}</p>
        </div>
        {last ? (
          <Button loading={paying} onClick={placeOrder} iconLeft={<Lock size={15} />}>
            Pay now
          </Button>
        ) : (
          <Button onClick={() => advance(open)}>Continue</Button>
        )}
      </div>
      {sheet}
    </div>
  );
}

export default function CheckoutPage() {
  const { isAuthenticated, status } = useAuth();
  const {
    data: info,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: qk.checkout,
    queryFn: checkoutApi.info,
    enabled: isAuthenticated,
    staleTime: 0,
  });

  if (status === 'checking' || status === 'idle') return <CheckoutSkeleton />;
  if (!isAuthenticated) return <SignInGate />;
  if (isLoading) return <CheckoutSkeleton />;
  if (isError)
    return (
      <div className={s.page}>
        <EmptyState
          title="We couldn’t open checkout"
          description={error.message}
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      </div>
    );
  if (!info.cart.items.length)
    return (
      <div className={s.page}>
        <Seo title="Checkout" noindex />
        <EmptyState
          icon={<ShoppingBag />}
          title="Your bag is empty"
          description="Choose a style and make it yours. It will wait in your bag while you browse."
          action={<Button to="/collections">Browse styles</Button>}
        />
      </div>
    );
  if (info.cart.items.some((i) => i.available === false))
    return (
      <div className={s.page}>
        <EmptyState
          title="Something in your bag has changed"
          description="A style was retired or a Market item sold out. Fix or remove it in your bag, then come back to check out."
          action={<Button to="/cart">Review my bag</Button>}
        />
      </div>
    );
  return (
    <>
      <Seo title="Checkout" noindex />
      <Checkout key={info.cart.items.map((i) => i.id).join()} info={info} />
    </>
  );
}
