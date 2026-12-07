import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BookOpen, CalendarPlus, Check, Clock, MapPin } from 'lucide-react';
import { checkoutApi, learnApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { cohortDates, cohortIcs, formatSchedule, longDate } from '@/lib/academy';
import { downloadIcs } from '@/lib/ics';
import { whatsappLink } from '@/config/site';
import { AnimatedCheck, Spinner } from '@/components/commerce/AnimatedCheck';
import { Seo } from '@/components/layout/Seo';
import { Button, Skeleton } from '@/components/ui';
import s from './enrol.module.scss';

const WAIT_MS = 90_000;
const DONE = ['failed', 'abandoned', 'reversed'];

/**
 * Where Paystack sends a student back after paying fees. Waits for the
 * server (which waits for the signed webhook), then welcomes them in.
 */
export default function EnrolledPage() {
  const [params] = useSearchParams();
  const ref = params.get('ref');
  const qc = useQueryClient();
  const started = useRef(Date.now());
  const [slow, setSlow] = useState(false);

  const payment = useQuery({
    queryKey: qk.payment(ref),
    queryFn: () => checkoutApi.payment(ref),
    enabled: !!ref,
    refetchInterval: (q) => {
      const p = q.state.data;
      if (p?.enrollment || DONE.includes(p?.status)) return false;
      return Date.now() - started.current > WAIT_MS ? 10_000 : 1500;
    },
  });
  const p = payment.data;
  const enrollmentId = p?.enrollment?.id;
  const course = useQuery({ queryKey: qk.course(enrollmentId), queryFn: () => learnApi.overview(enrollmentId), enabled: !!enrollmentId });

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 20_000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!enrollmentId) return;
    qc.invalidateQueries({ queryKey: qk.courses });
    qc.invalidateQueries({ queryKey: ['public'] }); // seats changed
  }, [enrollmentId, qc]);

  let body;
  if (!ref || payment.isError || (p && DONE.includes(p.status))) body = <NotPaid status={p?.status} />;
  else if (!p?.enrollment)
    body = (
      <div className={s.done} role="status" aria-live="polite">
        <Spinner />
        <h1 className={s.doneTitle}>{slow ? 'Still confirming with Paystack' : 'Confirming your payment'}</h1>
        <p className={s.doneLead}>
          {slow
            ? 'Bank transfers sometimes take a minute. You can leave this page: your seat appears under Learning in your account and we’ll email you as soon as it’s confirmed.'
            : 'This usually takes a few seconds. Please keep this page open.'}
        </p>
        {slow && <Button to="/account/learning">Go to my learning</Button>}
      </div>
    );
  else if (course.isLoading) body = <Skeleton height={420} radius={12} />;
  else if (p.kind === 'instalment') body = <FeePaid payment={p} course={course.data} />;
  else body = <Welcome course={course.data} payment={p} />;

  return (
    <>
      <Seo title={p?.enrollment ? 'Welcome to the Academy' : 'Confirming payment'} noindex />
      {body}
    </>
  );
}

function Welcome({ course, payment }) {
  if (!course) return null;
  const { cohort, programme, billing, nextSession } = course;
  return (
    <div className={s.done}>
      <AnimatedCheck />
      <p className={s.doneEyebrow}>Seat confirmed · {formatNaira(payment.amount)} paid</p>
      <h1 className={s.doneTitle}>Barka da zuwa. Welcome to {programme.title}.</h1>
      <p className={s.doneLead}>
        Your place in {cohort.name} is yours. Your workspace is open already: the week-one reading is waiting, and your tutor will see you on day one.
      </p>
      <div className={s.doneCard}>
        <ul className={s.doneList}>
          <li>
            <CalendarPlus size={16} aria-hidden="true" /> {cohortDates(cohort)}
            {nextSession ? `, first class ${longDate(nextSession.start)}` : ''}
          </li>
          <li>
            <Clock size={16} aria-hidden="true" /> {formatSchedule(cohort.schedule)}
          </li>
          <li>
            <MapPin size={16} aria-hidden="true" /> {cohort.location}
          </li>
          {billing.balanceDue > 0 && billing.next && (
            <li>
              <Check size={16} aria-hidden="true" /> Next instalment: {formatNaira(billing.next.amount)} by {longDate(billing.next.dueDate)}. We’ll remind you.
            </li>
          )}
        </ul>
      </div>
      <div className={s.doneActions}>
        <Button to={`/learn/${course.id}`} size="lg" iconLeft={<BookOpen size={16} />}>
          Open my workspace
        </Button>
        <Button variant="secondary" size="lg" iconLeft={<CalendarPlus size={16} />} onClick={() => downloadIcs(cohortIcs(cohort, programme), `north-wear-${programme.slug}-classes.ics`)}>
          Add classes to my calendar
        </Button>
      </div>
    </div>
  );
}

function FeePaid({ payment, course }) {
  return (
    <div className={s.done}>
      <AnimatedCheck />
      <p className={s.doneEyebrow}>Payment received</p>
      <h1 className={s.doneTitle}>Thank you. {formatNaira(payment.amount)} received.</h1>
      <p className={s.doneLead}>
        {course?.billing?.balanceDue > 0
          ? `Your remaining balance is ${formatNaira(course.billing.balanceDue)}.`
          : 'Your fees are paid in full. Everything in your workspace is open.'}
      </p>
      <div className={s.doneActions}>
        <Button to={`/learn/${course?.id || payment.enrollment.id}`} size="lg">
          Back to my workspace
        </Button>
      </div>
    </div>
  );
}

function NotPaid({ status }) {
  return (
    <div className={s.done}>
      <span style={{ color: 'var(--color-danger)' }}>
        <AlertCircle size={44} aria-hidden="true" />
      </span>
      <h1 className={s.doneTitle}>{status === 'abandoned' ? 'Payment not completed' : 'The payment didn’t go through'}</h1>
      <p className={s.doneLead}>Nothing was charged and no seat was taken. Go back and try again, or talk to us if your bank keeps declining.</p>
      <div className={s.doneActions}>
        <Button to="/academy">Back to the Academy</Button>
        <Button href={whatsappLink('Salam, my academy payment didn’t go through.')} variant="secondary" target="_blank" rel="noreferrer">
          Message us on WhatsApp
        </Button>
      </div>
    </div>
  );
}
