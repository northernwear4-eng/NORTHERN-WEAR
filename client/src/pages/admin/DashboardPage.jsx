import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Award, Briefcase, Inbox, CalendarDays, ClipboardCheck, Clock, GraduationCap, Mail, Package, PackageCheck, Ruler, Shirt, Star, Users, Wallet } from 'lucide-react';
import { ROLE_LABELS, ROLES } from '@northwear/shared/constants';
import { adminAcademyApi, adminApi, adminCommerceApi, qk } from '@/lib/endpoints';
import { useAuth } from '@/hooks/useAuth';
import { firstName, formatNaira, greeting } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { MyWork } from '@/components/admin/MyWork';
import s from './admin.module.scss';

// Recharts is heavy: it only loads with this panel.
const TryOnStatsPanel = lazy(() => import('@/components/admin/TryOnStatsPanel'));
const BusinessPanel = lazy(() => import('@/components/admin/BusinessPanel'));

function Kpi({ icon: Icon, label, value, sub, to, loading, tone }) {
  const body = (
    <Card className={s.kpi} interactive={!!to} padding="sm">
      <span className={s.kpiIcon} data-tone={tone} aria-hidden="true">
        <Icon size={18} />
      </span>
      <span className={s.kpiLabel}>{label}</span>
      {loading ? <Skeleton width={64} height={32} /> : <span className={s.kpiValue}>{value}</span>}
      {sub && <span className={s.kpiSub}>{sub}</span>}
    </Card>
  );
  return to ? (
    <PrefetchLink to={to} className={s.kpiLink}>
      {body}
    </PrefetchLink>
  ) : (
    body
  );
}

const timeFmt = new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', hour: 'numeric', minute: '2-digit' });

/** The workshop at a glance: what needs doing today. */
function CommerceOverview({ isAdmin }) {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminCommerceStats, queryFn: adminCommerceApi.stats, refetchInterval: 60_000 });
  if (isError) return <EmptyState compact title="Couldn't load the workshop numbers" action={<Button size="sm" onClick={() => refetch()}>Try again</Button>} />;
  const o = data?.orders;
  return (
    <>
      <div className={s.kpis}>
        <Kpi icon={Package} label="In production" value={o?.active} sub="Active orders" to="/admin/orders" loading={isLoading} />
        <Kpi icon={Ruler} label="Need measurements" value={o?.awaitingMeasurements} sub="Waiting on the customer" to="/admin/orders?view=table&status=awaiting_measurements" loading={isLoading} tone={o?.awaitingMeasurements ? 'warn' : undefined} />
        <Kpi icon={PackageCheck} label="Ready" value={o?.ready} sub="To collect or deliver" to="/admin/orders?view=table&status=ready" loading={isLoading} />
        <Kpi icon={Clock} label="Past promised date" value={o?.overdue} sub="Not yet ready" to="/admin/orders?view=table&status=active&sort=dueDate" loading={isLoading} tone={o?.overdue ? 'warn' : undefined} />
        {isAdmin && <Kpi icon={Wallet} label="Received this month" value={formatNaira(data?.revenueThisMonth || 0)} sub={`${formatNaira(data?.outstanding || 0)} still owed`} to="/admin/payments" loading={isLoading} />}
        <Kpi icon={CalendarDays} label="Appointments today" value={data?.appointments.today} sub="Kano time" to="/admin/appointments" loading={isLoading} />
        <Kpi icon={Star} label="Reviews to read" value={data?.pendingReviews} sub="Before they go live" to="/admin/reviews" loading={isLoading} />
      </div>
      {data?.appointments.upcoming.length > 0 && (
        <Card style={{ marginTop: 'var(--s-4)' }}>
          <CardHeader title="Coming up" description="The next bookings at the workshop and on the road." action={<Button to="/admin/appointments" size="sm" variant="secondary">Calendar</Button>} />
          <ul className={s.roadmap}>
            {data.appointments.upcoming.map((a) => (
              <li key={a.id}>
                <strong>{timeFmt.format(new Date(a.start))}</strong> {a.customer?.name} · {a.typeLabel}
                {a.staff?.name ? ` with ${a.staff.name}` : ''}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/** The academy at a glance: tutors see their own cohorts, admins see all. */
function AcademyOverview({ isAdmin }) {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminAcademyStats, queryFn: adminAcademyApi.stats, refetchInterval: 60_000 });
  if (isError) return <EmptyState compact title="Couldn't load the academy numbers" action={<Button size="sm" onClick={() => refetch()}>Try again</Button>} />;
  return (
    <section style={{ marginTop: 'var(--s-5)' }} aria-labelledby="academy-kpis">
      <h2 id="academy-kpis" className={s.eyebrow} style={{ marginBottom: 'var(--s-3)' }}>
        Academy
      </h2>
      <div className={s.kpis}>
        <Kpi icon={GraduationCap} label="Active students" value={data?.activeStudents} sub={isAdmin ? 'Across every cohort' : 'In your cohorts'} to="/admin/cohorts" loading={isLoading} />
        <Kpi icon={ClipboardCheck} label="Work to grade" value={data?.toGrade} sub="Oldest first" to="/admin/grading" loading={isLoading} tone={data?.toGrade ? 'warn' : undefined} />
        <Kpi icon={Award} label="Certificates this month" value={data?.certificatesThisMonth} sub="Issued and valid" to={isAdmin ? '/admin/certificates' : undefined} loading={isLoading} />
        {isAdmin && <Kpi icon={Users} label="Open cohorts" value={data?.openCohorts} sub={`${data?.seatsLeft ?? 0} seats left`} to="/admin/cohorts?status=open" loading={isLoading} />}
        {isAdmin && (
          <Kpi
            icon={Wallet}
            label="Fees overdue"
            value={data?.overdue.count}
            sub={data?.overdue.count ? `${formatNaira(data.overdue.amount)} outstanding` : 'Everyone is up to date'}
            to="/admin/enrolments?overdue=1"
            loading={isLoading}
            tone={data?.overdue.count ? 'warn' : undefined}
          />
        )}
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminStats, queryFn: adminApi.stats, enabled: isAdmin });

  const maxRole = Math.max(1, ...Object.values(data?.users.roles || {}));

  return (
    <div className={s.page}>
      <Seo title="Dashboard" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Dashboard</p>
          <h1 className={s.title}>
            {greeting()}, {firstName(user.name)}
          </h1>
        </div>
      </header>

      {/* A tailor's own bench comes first: it's what they open the dashboard for. */}
      {hasRole('admin', 'staff') && <MyWork />}

      {hasRole('admin', 'staff') && <CommerceOverview isAdmin={isAdmin} />}

      {isAdmin && (
        <Suspense fallback={<Skeleton height={420} radius={12} style={{ marginTop: 'var(--s-5)' }} />}>
          <BusinessPanel />
        </Suspense>
      )}

      {hasRole('admin', 'tutor') && <AcademyOverview isAdmin={isAdmin} />}

      {hasRole('admin', 'staff') && (
        <div style={{ margin: 'var(--s-5) 0' }}>
          <Suspense fallback={<Skeleton height={360} radius={12} />}>
            <TryOnStatsPanel />
          </Suspense>
        </div>
      )}

      {!isAdmin ? null : isError ? (
        <EmptyState icon={<AlertTriangle />} title="Couldn't load the numbers" description="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : (
        <>
          <div className={s.kpis}>
            <Kpi icon={Users} label="People" value={data?.users.total} sub={`${data?.users.roles.customer || 0} customers`} to="/admin/users" loading={isLoading} />
            <Kpi icon={Package} label="Open orders" value={data?.orders.open} sub="Across every stage" to="/admin/orders" loading={isLoading} />
            <Kpi icon={Shirt} label="Styles live" value={data?.catalogue.styles} sub={`${data?.catalogue.fabrics} fabrics`} loading={isLoading} />
            <Kpi
              icon={AlertTriangle}
              label="Low-stock fabrics"
              value={data?.catalogue.lowStock}
              sub="At or below reorder level"
              tone={data?.catalogue.lowStock ? 'warn' : undefined}
              loading={isLoading}
            />
            <Kpi icon={Inbox} label="Applicants to review" value={data?.careers.toReview} sub={`${data?.careers.newThisWeek || 0} new this week`} to="/admin/applicants" loading={isLoading} />
            <Kpi icon={Briefcase} label="Open roles" value={data?.careers.openJobs} sub={`${data?.careers.applications} applications in all`} to="/admin/jobs" loading={isLoading} />
            <Kpi icon={Mail} label="Newsletter" value={data?.newsletter.subscribers} sub="Subscribers" loading={isLoading} />
          </div>

          <div className={s.panels} data-single="">
            <Card>
              <CardHeader title="People by role" description="One account can hold several roles." action={<Button to="/admin/users" size="sm" variant="secondary">Manage</Button>} />
              <ul className={s.bars}>
                {ROLES.values.map((r) => {
                  const n = data?.users.roles[r] || 0;
                  return (
                    <li key={r}>
                      <span className={s.barLabel}>{ROLE_LABELS[r]}</span>
                      <span className={s.barTrack}>{isLoading ? <Skeleton height={8} /> : <span className={s.barFill} style={{ width: `${(n / maxRole) * 100}%` }} />}</span>
                      <span className={s.barValue}>{isLoading ? '–' : n}</span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
