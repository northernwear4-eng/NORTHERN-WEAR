import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, BellRing, CalendarDays, Clock, Lock, MapPin, ShieldCheck } from 'lucide-react';
import { enrolDetailsSchema } from '@northwear/shared/schemas';
import { ERROR_CODES } from '@northwear/shared/constants';
import { academyApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { cohortDates, formatSchedule, seatsText, longDate, EXPERIENCE_OPTIONS } from '@/lib/academy';
import { useAuth, useRequireAuth } from '@/hooks/useAuth';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { usePayment } from '@/components/commerce/usePayment';
import { Button, EmptyState, Img, Input, RadioCards, Skeleton, Stepper, Textarea } from '@/components/ui';
import s from './enrol.module.scss';

const STEPS = [{ id: 'cohort', label: 'Cohort' }, { id: 'details', label: 'Your details' }, { id: 'plan', label: 'Payment plan' }, { id: 'pay', label: 'Pay' }];
const blankDetails = { name: '', email: '', phone: '', experience: '', goal: '' };

export default function EnrolPage() {
  const { cohortId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const requireAuth = useRequireAuth();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: qk.cohort(cohortId),
    queryFn: () => academyApi.cohort(cohortId),
    refetchInterval: 30_000, // seats are live
  });

  const draft = usePersistentDraft(data ? `enrol:${data.programme.id}` : 'enrol:pending', { enabled: !!data });
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState(blankDetails);
  const [plan, setPlan] = useState('full');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const restored = useRef(false);
  const headingRef = useRef(null);
  const firstRender = useRef(true);

  const { pay, sheet } = usePayment({ returnPath: '/academy/enrolled', onPaid: () => draft.clear() });

  // Put back what they had typed (refresh, or coming back after signing in).
  useEffect(() => {
    if (!data || !draft.ready || restored.current) return;
    restored.current = true;
    const saved = draft.saved?.data;
    const prefill = data.prefill || {};
    setDetails({ ...blankDetails, ...Object.fromEntries(Object.entries(prefill).filter(([, v]) => v)), ...(saved?.details || {}) });
    if (saved?.plan && data.plans[saved.plan]) setPlan(saved.plan);
    if (typeof saved?.step === 'number') setStep(Math.min(saved.step, 3));
  }, [data, draft.ready, draft.saved]);

  // Signing in mid-way fills any gaps from the account.
  useEffect(() => {
    if (!user) return;
    setDetails((d) => ({ ...d, name: d.name || user.name || '', email: d.email || user.email || '', phone: d.phone || user.phone || '' }));
  }, [user]);

  useEffect(() => {
    if (restored.current && data) draft.save({ step, details, plan, cohortId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, details, plan]);

  // Move focus to the step heading so keyboard and screen-reader users follow along.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  if (isLoading) return <EnrolSkeleton />;
  if (isError)
    return (
      <div className={s.page}>
        <EmptyState
          title={error?.status === 404 ? 'That cohort isn’t taking enrolments' : 'We couldn’t load this page'}
          description={error?.status === 404 ? 'It may have started already. Have a look at the dates that are open.' : 'Check your connection and try again.'}
          action={error?.status === 404 ? <Button to="/academy">See programmes</Button> : <Button onClick={() => refetch()}>Try again</Button>}
        />
      </div>
    );

  const { cohort, programme, cohorts, plans, mine } = data;
  const parts = plans[plan] || plans.full;
  const dueNow = parts[0].amount;
  const full = cohort.status !== 'open' || cohort.seatsLeft <= 0;

  if (mine)
    return (
      <div className={s.page}>
        <EmptyState
          title="You’re already enrolled"
          description={`Your seat in ${cohort.name} is confirmed. Everything for the course is in your workspace.`}
          action={<Button to={`/learn/${mine.enrollment}`}>Open my workspace</Button>}
        />
      </div>
    );

  const set = (key, value) => {
    setDetails((d) => ({ ...d, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const go = (n) => setStep(Math.max(0, Math.min(3, n)));

  function validateDetails() {
    const r = enrolDetailsSchema.safeParse(details);
    if (r.success) return true;
    const fe = {};
    for (const i of r.error.issues) fe[i.path[0]] ??= i.message;
    setErrors(fe);
    setStep(1);
    requestAnimationFrame(() => document.querySelector(`[name="${Object.keys(fe)[0]}"]`)?.focus());
    return false;
  }

  function next() {
    if (step === 0 && full) return;
    if (step === 1 && !validateDetails()) return;
    go(step + 1);
  }

  async function submit() {
    if (!validateDetails()) return;
    setBusy(true);
    try {
      const init = await academyApi.enrol(cohortId, { details: enrolDetailsSchema.parse(details), paymentPlan: plan, expectedAmount: dueNow });
      if (init.free) {
        draft.clear();
        navigate(`/learn/${init.enrollment}?welcome=1`);
        return;
      }
      await pay(init);
    } catch (err) {
      if (err.code === ERROR_CODES.ALREADY_ENROLLED) {
        draft.clear();
        navigate(`/learn/${err.fields.enrollment}`);
      } else if (err.code === ERROR_CODES.COHORT_FULL) {
        toast.error('That seat has just gone', { description: err.message });
        await queryClient.invalidateQueries({ queryKey: qk.cohort(cohortId) });
        go(0);
      } else if (err.code === ERROR_CODES.PRICE_CHANGED) {
        toast.error(err.message);
        await refetch();
      } else if (err.fields) {
        setErrors(Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k.replace(/^details\./, ''), v])));
        go(1);
      } else {
        toast.error(err.message || 'We couldn’t start the payment. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  const switchCohort = (id) => {
    if (id !== cohortId) navigate(`/academy/enrol/${id}`, { replace: true });
  };

  return (
    <div className={s.page}>
      <header className={s.head}>
        <Button to={`/academy/${programme.slug}`} variant="link" iconLeft={<ArrowLeft size={16} />}>
          {programme.title}
        </Button>
        <h1 className={s.title}>Enrol</h1>
      </header>

      <Stepper steps={STEPS} current={step} onStepClick={(i) => i < step && go(i)} className={s.stepper} />

      <div className={s.layout}>
        <div className={s.panel}>
          {step === 0 && (
            <section aria-labelledby="enrol-step">
              <h2 id="enrol-step" ref={headingRef} tabIndex={-1} className={s.stepTitle}>
                Choose your cohort
              </h2>
              <RadioCards
                name="cohort"
                legend="Cohort"
                hideLegend
                columns={1}
                value={cohortId}
                onChange={switchCohort}
                options={cohorts.map((c) => ({
                  value: c.id,
                  label: c.name,
                  description: `${cohortDates(c)} · ${formatSchedule(c.schedule)}`,
                  meta: seatsText(c),
                }))}
              />
              {full && <WaitlistNotice cohort={cohort} cohortId={cohortId} programmeSlug={programme.slug} />}
            </section>
          )}

          {step === 1 && (
            <section aria-labelledby="enrol-step" className={s.fields}>
              <h2 id="enrol-step" ref={headingRef} tabIndex={-1} className={s.stepTitle}>
                About you
              </h2>
              <p className={s.hint}>For your certificate and so your tutor can reach you. Write your name the way you want it printed.</p>
              <Input label="Full name" name="name" value={details.name} onChange={(e) => set('name', e.target.value)} error={errors.name} autoComplete="name" required />
              <div className={s.grid2}>
                <Input label="Email" name="email" type="email" value={details.email} onChange={(e) => set('email', e.target.value)} error={errors.email} autoComplete="email" required />
                <Input label="Phone (WhatsApp if you have it)" name="phone" type="tel" value={details.phone} onChange={(e) => set('phone', e.target.value)} error={errors.phone} autoComplete="tel" required />
              </div>
              <RadioCards name="experience" legend="How much have you sewn before?" columns={1} size="sm" value={details.experience} onChange={(v) => set('experience', v)} options={EXPERIENCE_OPTIONS} error={errors.experience} />
              <Textarea label="Anything you’d like your tutor to know?" name="goal" optional rows={3} value={details.goal} onChange={(e) => set('goal', e.target.value)} error={errors.goal} placeholder="e.g. I want to start taking orders from home" />
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby="enrol-step">
              <h2 id="enrol-step" ref={headingRef} tabIndex={-1} className={s.stepTitle}>
                How would you like to pay?
              </h2>
              <RadioCards
                name="plan"
                legend="Payment plan"
                hideLegend
                columns={1}
                value={plan}
                onChange={setPlan}
                options={[
                  { value: 'full', label: 'Pay in full', description: 'One payment and you’re done.', meta: formatNaira(programme.fee) },
                  ...(plans.instalments
                    ? [{ value: 'instalments', label: `${plans.instalments.length} instalments`, description: `${formatNaira(plans.instalments[0].amount)} today to secure your seat, the rest spread across the course.`, meta: `${formatNaira(plans.instalments[0].amount)} today` }]
                    : []),
                ]}
              />
              {plan === 'instalments' && plans.instalments && (
                <ol className={s.schedule} aria-label="Instalment schedule">
                  {plans.instalments.map((p, i) => (
                    <li key={p.n}>
                      <span>{i === 0 ? 'Today' : `By ${longDate(p.dueDate)}`}</span>
                      <strong>{formatNaira(p.amount)}</strong>
                    </li>
                  ))}
                </ol>
              )}
              {plan === 'instalments' && (
                <p className={s.hint}>We’ll remind you a few days before each one. If a payment is late, nothing is taken away for a week; after that, new lessons wait until it’s paid.</p>
              )}
            </section>
          )}

          {step === 3 && (
            <section aria-labelledby="enrol-step" className={s.review}>
              <h2 id="enrol-step" ref={headingRef} tabIndex={-1} className={s.stepTitle}>
                Check and pay
              </h2>
              <dl className={s.reviewList}>
                <div>
                  <dt>Cohort</dt>
                  <dd>
                    {cohort.name} · {cohortDates(cohort)}
                  </dd>
                  <button type="button" className={s.linkBtn} onClick={() => go(0)}>
                    Change
                  </button>
                </div>
                <div>
                  <dt>Student</dt>
                  <dd>
                    {details.name}
                    <br />
                    <span className={s.muted}>
                      {details.email} · {details.phone}
                    </span>
                  </dd>
                  <button type="button" className={s.linkBtn} onClick={() => go(1)}>
                    Change
                  </button>
                </div>
                <div>
                  <dt>Plan</dt>
                  <dd>{plan === 'full' ? 'Pay in full' : `${parts.length} instalments`}</dd>
                  <button type="button" className={s.linkBtn} onClick={() => go(2)}>
                    Change
                  </button>
                </div>
              </dl>
              <p className={s.secure}>
                <ShieldCheck size={15} aria-hidden="true" /> Your seat is confirmed the moment Paystack tells us the payment went through. If you close the window, nothing is charged.
              </p>
            </section>
          )}

          <div className={s.nav}>
            {step > 0 && (
              <Button variant="ghost" onClick={() => go(step - 1)} disabled={busy}>
                Back
              </Button>
            )}
            {step < 3 ? (
              <Button onClick={next} disabled={step === 0 && full} className={s.navMain}>
                Continue
              </Button>
            ) : (
              <Button
                size="lg"
                iconLeft={<Lock size={16} />}
                loading={busy}
                disabled={full}
                className={s.navMain}
                onClick={() => requireAuth(() => submit(), { reason: 'Sign in or create an account to secure your seat. Everything you’ve entered is kept.' })}
              >
                Pay {formatNaira(dueNow)}
              </Button>
            )}
          </div>
        </div>

        <aside className={s.summary} aria-label="Summary">
          <div className={s.summaryArt}>
            <Img src={programme.coverImage?.url} alt="" ratio={16 / 9} sizes="360px" />
          </div>
          <div className={s.summaryBody}>
            <p className={s.summaryProg}>{programme.title}</p>
            <p className={s.summaryCohort}>{cohort.name}</p>
            <ul className={s.summaryMeta}>
              <li>
                <CalendarDays size={15} aria-hidden="true" /> {cohortDates(cohort)}
              </li>
              <li>
                <Clock size={15} aria-hidden="true" /> {formatSchedule(cohort.schedule)}
              </li>
              <li>
                <MapPin size={15} aria-hidden="true" /> {cohort.location}
              </li>
            </ul>
            <dl className={s.summaryTotals}>
              <div>
                <dt>Programme fee</dt>
                <dd>{formatNaira(programme.fee)}</dd>
              </div>
              <div className={s.dueRow}>
                <dt>Due today</dt>
                <dd>{formatNaira(dueNow)}</dd>
              </div>
            </dl>
            <p className={s.seatsLive} aria-live="polite">
              {seatsText(cohort)}
            </p>
          </div>
        </aside>
      </div>
      {sheet}
    </div>
  );
}

function WaitlistNotice({ cohort, cohortId, programmeSlug }) {
  const queryClient = useQueryClient();
  const requireAuth = useRequireAuth();
  const [busy, setBusy] = useState(false);
  const join = async () => {
    setBusy(true);
    try {
      await academyApi.joinWaitlist(cohortId);
      await Promise.all([queryClient.invalidateQueries({ queryKey: qk.cohort(cohortId) }), queryClient.invalidateQueries({ queryKey: qk.programme(programmeSlug) })]);
      toast.success('You’re on the waitlist', { description: 'We’ll email you the moment a seat opens.' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={s.waitlist} role="status">
      <p>
        <strong>{cohort.name} is full.</strong> {cohort.onWaitlist ? 'You’re on the waitlist; we’ll email you if a seat opens.' : 'Choose another date above, or join the waitlist and we’ll tell you first if someone drops out.'}
      </p>
      {!cohort.onWaitlist && (
        <Button variant="secondary" iconLeft={<BellRing size={16} />} loading={busy} onClick={() => requireAuth(join, { reason: 'Sign in so we can tell you when a seat opens.' })}>
          Join waitlist
        </Button>
      )}
    </div>
  );
}

function EnrolSkeleton() {
  return (
    <div className={s.page} aria-busy="true">
      <Skeleton width={200} height={14} />
      <Skeleton width={220} height={44} style={{ marginTop: 12 }} />
      <div className={s.layout} style={{ marginTop: 24 }}>
        <Skeleton height={320} radius={12} />
        <Skeleton height={320} radius={12} />
      </div>
    </div>
  );
}
