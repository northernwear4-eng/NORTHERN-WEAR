import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ClipboardCheck, Mail, Phone, Users } from 'lucide-react';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { cohortDates, formatSchedule } from '@/lib/academy';
import { formatNaira } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Avatar, Badge, Button, EmptyState, Skeleton, Table, Tabs } from '@/components/ui';
import { AttendanceSheet } from './AttendanceSheet';
import { CohortForm } from './CohortForm';
import { EnrolmentDrawer } from './EnrolmentDrawer';
import { COHORT_TONE, ENROL_TONE, useAcademyRefresh } from './shared';
import cm from '../commerce.module.scss';
import s from './academyAdmin.module.scss';

function MiniBar({ pct, label }) {
  return (
    <span className={s.miniBar} role="img" aria-label={label}>
      <span aria-hidden="true">
        <span style={{ width: `${Math.min(100, pct)}%` }} />
      </span>
      {pct}%
    </span>
  );
}

export default function CohortAdminPage() {
  const { id } = useParams();
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const refresh = useAcademyRefresh();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'roster';
  const student = params.get('student');
  const [saving, setSaving] = useState(false);
  const { data: c, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminCohort(id), queryFn: () => adminAcademyApi.cohort(id) });

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: k === 'tab' });
  };

  const save = async (body) => {
    setSaving(true);
    try {
      const res = await adminAcademyApi.updateCohort(id, body);
      refresh();
      toast.success('Cohort saved', res.waitlistNotified ? { description: `${res.waitlistNotified} on the waitlist were told a seat opened.` } : undefined);
      setParam('tab', null);
    } finally {
      setSaving(false);
    }
  };

  if (isLoading)
    return (
      <div className={cm.page}>
        <Skeleton width={300} height={40} />
        <Skeleton height={80} style={{ marginTop: 24 }} />
        <Skeleton height={360} radius={12} style={{ marginTop: 24 }} />
      </div>
    );
  if (isError || !c) return <EmptyState title="We couldn’t load this cohort" description="It may not be one of yours." action={<Button onClick={() => refetch()}>Try again</Button>} />;

  const waiting = c.roster.reduce((t, r) => t + r.submissions.waiting, 0);
  const owing = c.roster.filter((r) => r.overdue).length;

  const columns = [
    {
      key: 'name',
      header: 'Student',
      cell: (r) => (
        <span className={cm.stack} style={{ gridTemplateColumns: '36px 1fr', display: 'grid', gap: 10, alignItems: 'center' }}>
          <Avatar src={r.avatarUrl} name={r.name} size={36} />
          <span className={cm.stack}>
            <span className={cm.strong}>{r.name}</span>
            <span className={cm.mutedSmall}>{r.phone || r.email}</span>
          </span>
        </span>
      ),
    },
    { key: 'progress', header: 'Lessons', cell: (r) => <MiniBar pct={r.progressPct} label={`${r.progressPct}% of lessons done`} /> },
    { key: 'attendance', header: 'Attendance', cell: (r) => <MiniBar pct={r.attendancePct} label={`${r.attendancePct}% attendance`} /> },
    {
      key: 'work',
      header: 'Work',
      cell: (r) => (
        <span className={cm.stack}>
          <span>
            {r.submissions.graded}/{c.assignments} graded
          </span>
          {r.submissions.waiting > 0 && <span className={s.warnText}>{r.submissions.waiting} to grade</span>}
          {r.submissions.resubmit > 0 && <span className={cm.mutedSmall}>{r.submissions.resubmit} sent back</span>}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      hideable: true,
      cell: (r) =>
        r.balanceDue ? (
          <span className={cm.stack}>
            <span className={r.overdue ? s.warnText : undefined}>{formatNaira(r.balanceDue)}</span>
            {r.overdue && <span className={cm.mutedSmall}>{r.daysOverdue}d overdue</span>}
          </span>
        ) : (
          <span className={cm.mutedSmall}>Paid</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) =>
        r.certificate ? (
          <Badge tone={r.certificate.status === 'valid' ? 'gold' : 'outline'} size="sm">
            {r.certificate.status === 'valid' ? `Certified · ${r.finalGrade || ''}` : 'Certificate revoked'}
          </Badge>
        ) : (
          <Badge tone={ENROL_TONE[r.status]} size="sm">
            {r.statusLabel}
          </Badge>
        ),
    },
  ];

  const roster = (
    <Table
      caption={`Students on ${c.name}`}
      columns={columns}
      rows={c.roster}
      storageKey="admin-cohort-roster"
      onRowClick={(r) => setParam('student', r.id)}
      empty={<EmptyState compact icon={<Users />} title="Nobody has enrolled yet" description="Students appear here once their first payment clears." />}
    />
  );

  const waitlist = !c.waitlist.length ? (
    <EmptyState compact icon={<Users />} title="Nobody is waiting" description="When the cohort is full, people can join a waitlist from the programme page." />
  ) : (
    <>
      <p className={cm.muted} style={{ marginBottom: 12 }}>
        In the order they joined. Adding seats in Details emails everyone here that a place has opened; the first to pay gets it.
      </p>
      <ol className={cm.miniList}>
        {c.waitlist.map((w, i) => (
          <li key={w.id}>
            <span>
              {i + 1}. <strong>{w.name}</strong>
            </span>
            <span className={cm.rowActions}>
              <Button size="sm" variant="ghost" href={`mailto:${w.email}`} iconLeft={<Mail size={14} />}>
                Email
              </Button>
              {w.phone && (
                <Button size="sm" variant="ghost" href={`tel:${w.phone}`} iconLeft={<Phone size={14} />}>
                  Call
                </Button>
              )}
            </span>
          </li>
        ))}
      </ol>
    </>
  );

  return (
    <div className={cm.page}>
      <Seo title={c.name} noindex />
      <PrefetchLink to="/admin/cohorts" className={cm.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Cohorts
      </PrefetchLink>
      <header className={cm.head}>
        <div>
          <p className={cm.eyebrow}>{c.programme.title}</p>
          <h1 className={cm.title}>
            {c.name} <Badge tone={COHORT_TONE[c.status]}>{c.statusLabel}</Badge>
          </h1>
        </div>
        <div className={cm.rowActions}>
          <Button variant={waiting ? 'primary' : 'secondary'} to={`/admin/grading?cohort=${c.id}`} iconLeft={<ClipboardCheck size={16} />}>
            {waiting ? `Grade ${waiting}` : 'Grading'}
          </Button>
        </div>
      </header>

      <dl className={s.facts}>
        <div>
          <dt>Dates</dt>
          <dd>{cohortDates(c)}</dd>
        </div>
        <div>
          <dt>Classes</dt>
          <dd>{formatSchedule(c.schedule)}</dd>
        </div>
        <div>
          <dt>Students</dt>
          <dd>
            {c.enrolledCount} of {c.capacity}
            {owing ? <span className={s.warnText}> · {owing} behind on fees</span> : null}
          </dd>
        </div>
        <div>
          <dt>Sessions</dt>
          <dd>
            {c.sessions.held} held of {c.sessions.total}
          </dd>
        </div>
        <div>
          <dt>Tutors</dt>
          <dd>{c.tutors.map((t) => t.name).join(', ') || 'None yet'}</dd>
        </div>
        <div>
          <dt>Where</dt>
          <dd>{c.location}</dd>
        </div>
      </dl>

      <Tabs
        value={tab}
        onChange={(t) => setParam('tab', t === 'roster' ? null : t)}
        items={[
          { id: 'roster', label: 'Roster', count: c.roster.length, content: roster },
          { id: 'attendance', label: 'Register', content: <AttendanceSheet cohort={c} /> },
          { id: 'waitlist', label: 'Waitlist', count: c.waitlist.length, content: waitlist },
          ...(isAdmin
            ? [{ id: 'details', label: 'Details', content: <CohortForm key={`${c.id}-${c.capacity}-${c.status}`} cohort={c} onSave={save} saving={saving} onCancel={() => setParam('tab', null)} /> }]
            : []),
        ]}
      />

      <EnrolmentDrawer id={student} onClose={() => setParam('student', null)} />
    </div>
  );
}
