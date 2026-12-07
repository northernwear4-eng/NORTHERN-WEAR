import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, Check, Circle, Clock, Mail, Phone } from 'lucide-react';
import { manualPaymentInput } from '@northwear/shared/schemas';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { formatDate, formatNaira } from '@/lib/format';
import { EXPERIENCE_OPTIONS, longDate } from '@/lib/academy';
import { useAuth } from '@/hooks/useAuth';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, Drawer, EmptyState, Input, Modal, Skeleton } from '@/components/ui';
import { ENROL_TONE, SUB_TONE, useAcademyRefresh } from './shared';
import cm from '../commerce.module.scss';
import s from './academyAdmin.module.scss';

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'transfer', label: 'Transfer' },
  { value: 'pos', label: 'POS' },
];

/** Cash, transfer or POS taken at the workshop. */
function RecordPayment({ enrolment, onDone }) {
  const refresh = useAcademyRefresh();
  const suggested = Math.min(enrolment.billing.next?.amount || enrolment.billing.balanceDue, enrolment.billing.balanceDue);
  const { register, handleSubmit, watch, setValue, setError, formState } = useForm({
    resolver: zodResolver(manualPaymentInput),
    defaultValues: { amount: suggested, method: 'transfer', note: '' },
  });
  const method = watch('method');
  const submit = handleSubmit(async (body) => {
    try {
      const res = await adminAcademyApi.recordPayment(enrolment.id, body);
      refresh();
      toast.success(`${formatNaira(body.amount)} recorded`, { description: res.balanceDue ? `${formatNaira(res.balanceDue)} still to pay.` : 'Fees fully paid. The student has been emailed a receipt.' });
      onDone();
    } catch (err) {
      if (!applyServerErrors(err, setError)) toast.error(err.message);
    }
  });
  return (
    <form onSubmit={submit} className={cm.recordPay} noValidate>
      <p className={cm.subhead}>Record a payment</p>
      <Input label="Amount" prefix="₦" type="number" inputMode="numeric" error={formState.errors.amount?.message} hint={`Balance ${formatNaira(enrolment.billing.balanceDue)}`} {...register('amount')} />
      <div className={s.methods} role="radiogroup" aria-label="How was it paid?">
        {METHODS.map((m) => (
          <label key={m.value} className={s.chip}>
            <input type="radio" value={m.value} checked={method === m.value} onChange={() => setValue('method', m.value)} />
            {m.label}
          </label>
        ))}
      </div>
      <Input label="Note" optional placeholder="Bank reference, who paid…" {...register('note')} />
      <Button type="submit" loading={formState.isSubmitting}>
        Record payment
      </Button>
    </form>
  );
}

function StatusAction({ enrolment, onDone }) {
  const refresh = useAcademyRefresh();
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const change = async (status) => {
    setBusy(true);
    try {
      await adminAcademyApi.updateEnrollment(enrolment.id, { status });
      refresh();
      toast.success(status === 'withdrawn' ? 'Withdrawn. Their seat is free again.' : status === 'active' ? 'Back on the course.' : 'Marked completed.');
      setConfirm(null);
      onDone?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const copy = {
    withdrawn: { title: `Withdraw ${enrolment.details?.name}?`, body: 'Their seat frees up and the first person on the waitlist is emailed. Work and payments are kept; you can bring them back while there’s room.', cta: 'Withdraw', variant: 'destructive' },
    completed: { title: 'Mark the course completed?', body: 'Use this when they’ve finished but the certificate is being handled separately. It doesn’t issue a certificate.', cta: 'Mark completed', variant: 'primary' },
  };
  return (
    <>
      <div className={cm.rowActions}>
        {enrolment.status === 'active' && (
          <>
            <Button variant="secondary" size="sm" onClick={() => setConfirm('completed')}>
              Mark completed
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setConfirm('withdrawn')}>
              Withdraw
            </Button>
          </>
        )}
        {enrolment.status === 'withdrawn' && (
          <Button variant="secondary" size="sm" loading={busy} onClick={() => change('active')}>
            Bring back onto the course
          </Button>
        )}
      </div>
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        size="sm"
        title={copy[confirm]?.title}
        description={copy[confirm]?.body}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant={copy[confirm]?.variant} loading={busy} onClick={() => change(confirm)}>
              {copy[confirm]?.cta}
            </Button>
          </>
        }
      />
    </>
  );
}

function Body({ id }) {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [paying, setPaying] = useState(false);
  const { data: e, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminEnrollment(id), queryFn: () => adminAcademyApi.enrollment(id) });
  if (isLoading)
    return (
      <div className={cm.drawerBody}>
        <Skeleton height={80} />
        <Skeleton height={160} />
        <Skeleton height={160} />
      </div>
    );
  if (isError || !e) return <EmptyState compact title="We couldn’t load this enrolment" action={<Button size="sm" onClick={() => refetch()}>Try again</Button>} />;

  const b = e.billing;
  const exp = EXPERIENCE_OPTIONS.find((o) => o.value === e.details?.experience);
  const now = Date.now();

  return (
    <div className={cm.drawerBody}>
      <div className={s.badgeRow}>
        <Badge tone={ENROL_TONE[e.status]}>{e.statusLabel}</Badge>
        {b.overdue && (
          <Badge tone="gold" icon={<AlertTriangle size={12} />}>
            {b.daysOverdue} {b.daysOverdue === 1 ? 'day' : 'days'} overdue{b.limited ? ' · lessons paused' : ''}
          </Badge>
        )}
      </div>
      <p className={cm.muted}>
        {e.programme.title} ·{' '}
        <PrefetchLink to={`/admin/cohorts/${e.cohort.id}`} className={cm.rowLink}>
          {e.cohort.name}
        </PrefetchLink>
      </p>
      <p className={cm.contact}>
        {e.details?.email && (
          <a href={`mailto:${e.details.email}`}>
            <Mail size={14} aria-hidden="true" />
            &nbsp;{e.details.email}
          </a>
        )}
        {e.details?.phone && (
          <a href={`tel:${e.details.phone}`}>
            <Phone size={14} aria-hidden="true" />
            &nbsp;{e.details.phone}
          </a>
        )}
      </p>
      {(exp || e.details?.goal) && (
        <div>
          <p className={cm.sectionLabel}>About them</p>
          {exp && <p className={cm.muted}>{exp.label}</p>}
          {e.details?.goal && <p className={s.studentNote}>{e.details.goal}</p>}
        </div>
      )}

      <section className={cm.panel}>
        <p className={cm.subhead}>Fees</p>
        <dl className={cm.money}>
          <div>
            <dt>Fee</dt>
            <dd>{formatNaira(b.fee)}</dd>
          </div>
          <div>
            <dt>Paid</dt>
            <dd>{formatNaira(b.amountPaid)}</dd>
          </div>
          <div className={b.balanceDue ? cm.moneyDue : undefined}>
            <dt>Balance</dt>
            <dd>{formatNaira(b.balanceDue)}</dd>
          </div>
        </dl>
        {b.instalments?.length > 1 && (
          <ul className={s.instalments} aria-label="Instalments">
            {b.instalments.map((i) => {
              const late = !i.paidAt && new Date(i.dueDate).getTime() < now;
              return (
                <li key={i.n} data-paid={i.paidAt ? true : undefined} data-late={late || undefined}>
                  {i.paidAt ? <Check size={16} aria-label="Paid" /> : late ? <AlertTriangle size={16} aria-label="Overdue" /> : <Clock size={16} aria-label="Upcoming" />}
                  <span>
                    Part {i.n} · {i.paidAt ? `paid ${formatDate(i.paidAt)}` : `due ${longDate(i.dueDate)}`}
                  </span>
                  <strong>{formatNaira(i.amount)}</strong>
                </li>
              );
            })}
          </ul>
        )}
        {e.payments.length > 0 && (
          <ul className={cm.payList} aria-label="Payments">
            {e.payments.map((p) => (
              <li key={p.ref}>
                <span className={cm.stack}>
                  <span>{formatDate(p.paidAt, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  <span className={cm.mutedSmall}>{p.provider === 'manual' ? `At the workshop · ${p.method}` : 'Online'}</span>
                </span>
                <strong>{formatNaira(p.amount)}</strong>
              </li>
            ))}
          </ul>
        )}
        {isAdmin && b.balanceDue > 0 && ['active', 'completed'].includes(e.status) && (paying ? <RecordPayment enrolment={e} onDone={() => setPaying(false)} /> : (
          <Button variant="secondary" size="sm" onClick={() => setPaying(true)}>
            Record a payment
          </Button>
        ))}
      </section>

      <section className={cm.panel}>
        <p className={cm.subhead}>
          Certificate{' '}
          {e.certificate.issued ? (
            <Badge tone={e.certificate.issued.status === 'valid' ? 'gold' : 'outline'} size="sm">
              {e.certificate.issued.certNo}
              {e.certificate.issued.status === 'revoked' ? ' · revoked' : ''}
            </Badge>
          ) : e.certificate.eligible ? (
            <Badge tone="success" size="sm">Ready</Badge>
          ) : null}
        </p>
        <ul className={s.checks}>
          {e.certificate.checks.map((k) => (
            <li key={k.key} data-ok={k.passed || undefined}>
              {k.passed ? <Check size={16} aria-label="Passed" /> : <Circle size={16} aria-label="Not yet" />}
              <span>
                <strong>{k.label}</strong>
                {k.detail ? <span className={cm.mutedSmall}> · {k.detail}</span> : null}
              </span>
            </li>
          ))}
        </ul>
        <p className={cm.mutedSmall}>
          Attended {e.attendance.attended} of {e.attendance.held} classes held so far.
        </p>
      </section>

      <section className={cm.panel}>
        <p className={cm.subhead}>Work handed in</p>
        {!e.submissions.length ? (
          <p className={cm.muted}>Nothing yet.</p>
        ) : (
          <ul className={cm.miniList}>
            {e.submissions.map((x) => (
              <li key={x.id}>
                <PrefetchLink to={`/admin/grading?submission=${x.id}&status=${x.status}`}>
                  Week {x.assignment?.week}: {x.assignment?.title}
                </PrefetchLink>
                <span className={s.badgeRow}>
                  {x.score != null && (
                    <span className={cm.mutedSmall}>
                      {x.score}/{x.maxScore}
                    </span>
                  )}
                  <Badge tone={SUB_TONE[x.status]} size="sm">
                    {x.statusLabel}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isAdmin && <StatusAction enrolment={e} />}
    </div>
  );
}

/** Everything about one student on one course, in a side panel. */
export function EnrolmentDrawer({ id, onClose }) {
  const { data } = useQuery({ queryKey: qk.adminEnrollment(id), queryFn: () => adminAcademyApi.enrollment(id), enabled: !!id });
  return (
    <Drawer open={!!id} onClose={onClose} title={data?.details?.name || 'Student'} width={520}>
      {id && <Body id={id} />}
    </Drawer>
  );
}

