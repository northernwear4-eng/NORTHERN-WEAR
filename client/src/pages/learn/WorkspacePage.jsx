import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, CalendarClock, GraduationCap } from 'lucide-react';
import { learnApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { longDate } from '@/lib/academy';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState, Skeleton, Tabs } from '@/components/ui';
import { OverviewTab } from './OverviewTab';
import { LessonsTab } from './LessonsTab';
import { AssignmentsTab } from './AssignmentsTab';
import { AttendanceTab } from './AttendanceTab';
import { CertificateTab, Celebration, celebrated } from './CertificateTab';
import { PayFeesModal } from './PayFeesModal';
import s from './workspace.module.scss';

const TABS = ['overview', 'lessons', 'assignments', 'attendance', 'certificate'];

export default function WorkspacePage() {
  const { enrollmentId: id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : params.get('lesson') ? 'lessons' : 'overview';
  const [payOpen, setPayOpen] = useState(params.get('pay') === '1');
  const [celebrate, setCelebrate] = useState(false);

  const { data: c, isLoading, isError, error, refetch } = useQuery({ queryKey: qk.course(id), queryFn: () => learnApi.overview(id) });

  const issued = c?.certificate?.issued;
  useEffect(() => {
    if (issued?.status === 'valid' && !celebrated(issued.certNo)) setCelebrate(true);
  }, [issued]);

  const setTab = (next) =>
    setParams(
      (p) => {
        const out = new URLSearchParams(p);
        out.set('tab', next);
        out.delete('lesson');
        out.delete('pay');
        return out;
      },
      { replace: false }
    );

  if (isLoading) return <WorkspaceSkeleton />;
  if (isError) {
    if (error?.code === 'PAYMENT_REQUIRED')
      return (
        <div className={s.page}>
          <EmptyState
            icon={<GraduationCap size={28} />}
            title="Your seat isn’t confirmed yet"
            description="The payment for this enrolment didn’t complete. Finish it and the workspace opens straight away."
            action={<Button to={`/academy/enrol/${error.fields?.cohort}`}>Finish enrolling</Button>}
          />
        </div>
      );
    return (
      <div className={s.page}>
        <EmptyState
          icon={<AlertCircle size={28} />}
          title={error?.status === 404 ? 'We couldn’t find that course' : error?.status === 403 ? 'This course is closed' : 'We couldn’t load your workspace'}
          description={error?.status >= 500 || !error?.status ? 'Check your connection and try again.' : error.message}
          action={error?.status >= 500 || !error?.status ? <Button onClick={() => refetch()}>Try again</Button> : <Button to="/account/learning">My courses</Button>}
        />
      </div>
    );
  }

  const { programme, cohort, billing } = c;
  const items = [
    { id: 'overview', label: 'Overview', content: <OverviewTab course={c} onTab={setTab} onPay={() => setPayOpen(true)} /> },
    { id: 'lessons', label: 'Lessons', content: <LessonsTab id={id} course={c} onPay={() => setPayOpen(true)} /> },
    { id: 'assignments', label: 'Assignments', count: c.deadlines.length || undefined, content: <AssignmentsTab id={id} course={c} /> },
    { id: 'attendance', label: 'Attendance', content: <AttendanceTab id={id} course={c} /> },
    { id: 'certificate', label: 'Certificate', content: <CertificateTab course={c} onCelebrate={() => setCelebrate(true)} onPay={() => setPayOpen(true)} /> },
  ];

  return (
    <div className={s.page}>
      <Seo title={`${programme.title} · Workspace`} noindex />
      <header className={s.head}>
        <p className={s.eyebrow}>
          {cohort.name}
          {c.status === 'active' && c.week > 0 ? ` · Week ${Math.min(c.week, programme.durationWeeks)} of ${programme.durationWeeks}` : ''}
          {c.status === 'completed' ? ' · Completed' : ''}
        </p>
        <h1 className={s.title}>{programme.title}</h1>
      </header>

      {billing.overdue ? (
        <div className={s.banner} data-tone={billing.limited ? 'strong' : 'gentle'} role="status">
          <CalendarClock size={18} aria-hidden="true" />
          <p>
            {billing.limited ? (
              <>
                New lessons are waiting until your <strong>{formatNaira(billing.next.amount)}</strong> instalment is paid. Everything you’ve already done stays open, and you can still come to class.
              </>
            ) : (
              <>
                Your instalment of <strong>{formatNaira(billing.next.amount)}</strong> was due on {longDate(billing.next.dueDate)}. Everything stays open until {longDate(billing.graceEndsAt)}.
              </>
            )}
          </p>
          <Button size="sm" onClick={() => setPayOpen(true)}>
            Pay now
          </Button>
        </div>
      ) : billing.next && billing.balanceDue > 0 && new Date(billing.next.dueDate) - Date.now() < 7 * 86_400_000 ? (
        <div className={s.banner} data-tone="info" role="status">
          <CalendarClock size={18} aria-hidden="true" />
          <p>
            Your next instalment of <strong>{formatNaira(billing.next.amount)}</strong> is due {longDate(billing.next.dueDate)}.
          </p>
          <Button size="sm" variant="secondary" onClick={() => setPayOpen(true)}>
            Pay early
          </Button>
        </div>
      ) : null}

      <Tabs items={items} value={tab} onChange={setTab} className={s.tabs} panelClassName={s.panel} />

      <PayFeesModal id={id} course={c} open={payOpen} onClose={() => setPayOpen(false)} />
      {celebrate && issued && <Celebration cert={issued} course={c} onClose={() => setCelebrate(false)} />}
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className={s.page} aria-busy="true" aria-label="Loading your workspace">
      <Skeleton width={220} height={12} />
      <div style={{ marginTop: 12 }}>
        <Skeleton width="min(520px, 90%)" height={44} />
      </div>
      <div className={s.overviewGrid} style={{ marginTop: 32 }}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={180} radius={12} />
        ))}
      </div>
    </div>
  );
}
