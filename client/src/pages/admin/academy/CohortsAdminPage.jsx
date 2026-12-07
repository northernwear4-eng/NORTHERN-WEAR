import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { GraduationCap, Plus } from 'lucide-react';
import { COHORT_STATUS, COHORT_STATUS_LABELS } from '@northwear/shared/constants';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { cohortDates, formatSchedule } from '@/lib/academy';
import { useAuth } from '@/hooks/useAuth';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Drawer, EmptyState, Select, Table } from '@/components/ui';
import { CohortForm } from './CohortForm';
import { COHORT_TONE, useAcademyRefresh } from './shared';
import cm from '../commerce.module.scss';

export default function CohortsAdminPage() {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const navigate = useNavigate();
  const refresh = useAcademyRefresh();
  const [params, setParams] = useSearchParams();
  const [saving, setSaving] = useState(false);
  const creating = isAdmin && params.has('new');

  const query = useMemo(() => ({ status: params.get('status') || undefined, programme: params.get('programme') || undefined }), [params]);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminCohorts(query), queryFn: () => adminAcademyApi.cohorts(query), placeholderData: keepPreviousData });
  // Programme filter options come from the unfiltered list, so tutors get theirs too.
  const all = useQuery({ queryKey: qk.adminCohorts({}), queryFn: () => adminAcademyApi.cohorts({}) });
  const programmes = useMemo(() => {
    const map = new Map();
    for (const c of all.data || []) if (c.programme) map.set(c.programme.id, c.programme.title);
    return [...map.entries()].map(([value, label]) => ({ value, label }));
  }, [all.data]);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v != null && (v !== '' || k === 'new') ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: k !== 'new' });
  };

  const create = async (body) => {
    setSaving(true);
    try {
      const made = await adminAcademyApi.createCohort(body);
      refresh();
      toast.success('Cohort opened', { description: 'It’s on the programme page now, taking enrolments.' });
      navigate(`/admin/cohorts/${made.id}`);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'name',
      header: 'Cohort',
      cell: (c) => (
        <span className={cm.stack}>
          <span className={cm.strong}>{c.name}</span>
          <span className={cm.mutedSmall}>{c.programme?.title}</span>
        </span>
      ),
    },
    { key: 'dates', header: 'Dates', cell: (c) => cohortDates(c) },
    { key: 'schedule', header: 'Classes', hideable: true, cell: (c) => <span className={cm.mutedSmall}>{formatSchedule(c.schedule)}</span> },
    {
      key: 'seats',
      header: 'Students',
      align: 'right',
      cell: (c) => (
        <span className={cm.stack}>
          <span>
            {c.enrolledCount}/{c.capacity}
          </span>
          {c.waitlistCount > 0 && <span className={cm.mutedSmall}>{c.waitlistCount} waiting</span>}
        </span>
      ),
    },
    { key: 'tutors', header: 'Tutors', hideable: true, cell: (c) => (c.tutors.length ? c.tutors.map((t) => t.name).join(', ') : <span className={cm.mutedSmall}>None yet</span>) },
    {
      key: 'status',
      header: 'Status',
      cell: (c) => (
        <Badge tone={COHORT_TONE[c.status]} size="sm">
          {c.statusLabel}
        </Badge>
      ),
    },
  ];

  return (
    <div className={cm.page}>
      <Seo title="Cohorts" noindex />
      <header className={cm.head}>
        <div>
          <p className={cm.eyebrow}>Academy</p>
          <h1 className={cm.title}>{isAdmin ? 'Cohorts' : 'My cohorts'}</h1>
          <p className={cm.muted}>{isAdmin ? 'Every intake, past and present.' : 'The classes you teach. Open one for its register and roster.'}</p>
        </div>
        {isAdmin && (
          <Button iconLeft={<Plus size={16} />} onClick={() => setParam('new', '')}>
            New cohort
          </Button>
        )}
      </header>
      <div className={cm.filters}>
        <Select aria-label="Programme" placeholder="Every programme" value={params.get('programme') || ''} onChange={(e) => setParam('programme', e.target.value)} options={programmes} />
        <Select aria-label="Status" placeholder="Any status" value={params.get('status') || ''} onChange={(e) => setParam('status', e.target.value)} options={COHORT_STATUS.values.map((v) => ({ value: v, label: COHORT_STATUS_LABELS[v] }))} />
      </div>
      {isError ? (
        <EmptyState title="We couldn’t load the cohorts" action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : (
        <Table
          caption="Cohorts"
          columns={columns}
          rows={data || []}
          loading={isLoading}
          storageKey="admin-cohorts"
          onRowClick={(c) => navigate(`/admin/cohorts/${c.id}`)}
          empty={
            <EmptyState
              compact
              icon={<GraduationCap />}
              title={isAdmin ? 'No cohorts match' : 'You’re not teaching a cohort yet'}
              description={isAdmin ? undefined : 'An admin adds you as a tutor on the cohort. It shows up here straight away.'}
            />
          }
        />
      )}

      <Drawer open={creating} onClose={() => setParam('new', null)} title="New cohort" width={600}>
        {creating && <CohortForm programmeId={params.get('new') || undefined} onSave={create} saving={saving} onCancel={() => setParam('new', null)} />}
      </Drawer>
    </div>
  );
}
