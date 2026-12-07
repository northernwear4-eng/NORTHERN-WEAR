import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, UserPlus } from 'lucide-react';
import { ENROLLMENT_STATUS, ENROLLMENT_STATUS_LABELS } from '@northwear/shared/constants';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { useDebounced } from '@/hooks/useDebounced';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Checkbox, EmptyState, Input, Select, Table } from '@/components/ui';
import { EnrolmentDrawer } from './EnrolmentDrawer';
import { ENROL_TONE } from './shared';
import cm from '../commerce.module.scss';
import s from './academyAdmin.module.scss';

export default function EnrolmentsAdminPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounced(q);
  const page = Number(params.get('page') || 1);
  const sort = params.get('sort') || '-createdAt';

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    if (!['page', 'open'].includes(k)) next.delete('page');
    setParams(next, { replace: k === 'q' });
  };
  useEffect(() => {
    if ((params.get('q') || '') !== debouncedQ) setParam('q', debouncedQ);
  }, [debouncedQ]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useMemo(
    () => ({
      page,
      limit: 25,
      sort,
      q: params.get('q') || undefined,
      status: params.get('status') || undefined,
      cohort: params.get('cohort') || undefined,
      overdue: params.get('overdue') ? 'true' : undefined,
    }),
    [page, sort, params]
  );
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminEnrollments(query), queryFn: () => adminAcademyApi.enrollments(query), placeholderData: keepPreviousData });
  const cohorts = useQuery({ queryKey: qk.adminCohorts({}), queryFn: () => adminAcademyApi.cohorts({}) });

  const planLabel = (p) => (p === 'instalments' ? 'Instalments' : 'In full');

  const columns = [
    {
      key: 'name',
      header: 'Student',
      cell: (e) => (
        <span className={cm.stack}>
          <span className={cm.strong}>{e.name}</span>
          <span className={cm.mutedSmall}>{e.phone || e.email}</span>
        </span>
      ),
    },
    {
      key: 'cohort',
      header: 'Course',
      cell: (e) => (
        <span className={cm.stack}>
          <span>{e.programme}</span>
          <span className={cm.mutedSmall}>{e.cohort?.name}</span>
        </span>
      ),
    },
    { key: 'createdAt', header: 'Enrolled', sortable: true, hideable: true, cell: (e) => formatDate(e.enrolledAt) },
    { key: 'plan', header: 'Plan', hideable: true, cell: (e) => planLabel(e.paymentPlan) },
    {
      key: 'balanceDue',
      header: 'Balance',
      sortable: true,
      align: 'right',
      cell: (e) =>
        e.balanceDue ? (
          <span className={cm.stack}>
            <span className={e.overdue ? s.warnText : undefined}>{formatNaira(e.balanceDue)}</span>
            <span className={cm.mutedSmall}>{e.overdue ? `${e.daysOverdue}d overdue` : `of ${formatNaira(e.fee)}`}</span>
          </span>
        ) : (
          <span className={cm.mutedSmall}>Paid {formatNaira(e.amountPaid)}</span>
        ),
    },
    { key: 'attendancePct', header: 'Attendance', sortable: true, align: 'right', hideable: true, cell: (e) => `${e.attendancePct}%` },
    {
      key: 'status',
      header: 'Status',
      cell: (e) => (
        <span className={s.badgeRow}>
          <Badge tone={ENROL_TONE[e.status]} size="sm">
            {e.statusLabel}
          </Badge>
          {e.finalGrade && (
            <Badge tone="gold" size="sm">
              {e.finalGrade}
            </Badge>
          )}
        </span>
      ),
    },
  ];

  return (
    <div className={cm.page}>
      <Seo title="Enrolments" noindex />
      <header className={cm.head}>
        <div>
          <p className={cm.eyebrow}>Academy</p>
          <h1 className={cm.title}>Enrolments</h1>
          <p className={cm.muted}>Every student on every course: fees, attendance and where they are with the certificate.</p>
        </div>
      </header>
      <div className={cm.filters}>
        <Input aria-label="Search students" placeholder="Name, email or phone" prefix={<Search size={16} />} type="search" value={q} onChange={(e) => setQ(e.target.value)} className={cm.searchField} />
        <Select
          aria-label="Cohort"
          placeholder="Every cohort"
          value={params.get('cohort') || ''}
          onChange={(e) => setParam('cohort', e.target.value)}
          options={(cohorts.data || []).map((c) => ({ value: c.id, label: `${c.programme?.title}: ${c.name}` }))}
        />
        <Select
          aria-label="Status"
          placeholder="Any status"
          value={params.get('status') || ''}
          onChange={(e) => setParam('status', e.target.value)}
          options={ENROLLMENT_STATUS.values.map((v) => ({ value: v, label: ENROLLMENT_STATUS_LABELS[v] }))}
        />
        <Checkbox label="Behind on fees" checked={!!params.get('overdue')} onChange={(e) => setParam('overdue', e.target.checked ? '1' : null)} />
      </div>
      {isError ? (
        <EmptyState title="We couldn’t load enrolments" action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : (
        <Table
          caption="Enrolments"
          columns={columns}
          rows={data?.data || []}
          loading={isLoading}
          sort={{ key: sort.replace(/^-/, ''), dir: sort.startsWith('-') ? 'desc' : 'asc' }}
          onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
          storageKey="admin-enrolments"
          onRowClick={(e) => setParam('open', e.id)}
          empty={<EmptyState compact icon={<UserPlus />} title="No enrolments match" />}
          pagination={data && { ...data.meta, onPageChange: (p) => setParam('page', String(p)) }}
        />
      )}
      <EnrolmentDrawer id={params.get('open')} onClose={() => setParam('open', null)} />
    </div>
  );
}
