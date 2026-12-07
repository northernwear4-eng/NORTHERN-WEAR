import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Briefcase, ExternalLink, Pencil, Plus, Users } from 'lucide-react';
import { adminCareersApi, qk } from '@/lib/endpoints';
import { closesText } from '@/lib/careers';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, Drawer, EmptyState, Modal, Skeleton } from '@/components/ui';
import { JobForm } from './JobForm';
import { useCareersRefresh } from './shared';
import a from '../admin.module.scss';
import s from './careersAdmin.module.scss';

export default function JobsAdminPage() {
  const [params, setParams] = useSearchParams();
  const refresh = useCareersRefresh();
  const editing = params.get('edit'); // a job id, or "new"
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminJobs, queryFn: adminCareersApi.jobs });

  const job = editing && editing !== 'new' ? data?.jobs.find((j) => j.id === editing) : null;
  const open = (id) => setParams(id ? { edit: id } : {}, { replace: true });
  const close = () => open(null);

  const save = async (body) => {
    setSaving(true);
    try {
      if (job) {
        await adminCareersApi.updateJob(job.id, body);
        toast.success('Role saved');
      } else {
        await adminCareersApi.createJob(body);
        toast.success(body.open ? 'Role published' : 'Role saved as closed', { description: body.open ? 'It’s on the careers page now.' : undefined });
      }
      refresh();
      close();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    try {
      await adminCareersApi.removeJob(job.id);
      toast.success('Role deleted');
      refresh();
      setConfirmDelete(false);
      close();
    } catch (err) {
      toast.error(err.message);
      setConfirmDelete(false);
    }
  };

  const openJobs = data?.jobs.filter((j) => j.open) || [];
  const closedJobs = data?.jobs.filter((j) => !j.open) || [];

  return (
    <div className={a.page}>
      <Seo title="Jobs" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>People</p>
          <h1 className={a.title}>Jobs</h1>
          <p className={a.muted}>The roles on the careers page. Applicants for all of them come into one pipeline.</p>
        </div>
        <div className={s.headActions}>
          <Button to="/admin/applicants" variant="secondary" iconLeft={<Users size={16} />}>
            Applicants
          </Button>
          <Button iconLeft={<Plus size={16} />} onClick={() => open('new')}>
            New role
          </Button>
        </div>
      </header>

      {isLoading && (
        <div className={s.jobList}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={96} radius={12} />
          ))}
        </div>
      )}
      {isError && <EmptyState title="We couldn’t load the roles" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.jobs.length && (
        <EmptyState icon={<Briefcase />} title="No roles yet" description="Write the first listing. Applicants send photos of their work, so say what you’d like to see." action={<Button onClick={() => open('new')}>New role</Button>} />
      )}

      {data && data.jobs.length > 0 && (
        <>
          <h2 className={s.groupHead}>Open ({openJobs.length})</h2>
          {openJobs.length ? (
            <ul className={s.jobList}>
              {openJobs.map((j) => (
                <JobRow key={j.id} j={j} onEdit={() => open(j.id)} />
              ))}
              <TalentPoolRow counts={data.talentPool} />
            </ul>
          ) : (
            <p className={a.muted}>Nothing open. The careers page invites people to join the talent pool instead.</p>
          )}
          {closedJobs.length > 0 && (
            <>
              <h2 className={s.groupHead}>Closed ({closedJobs.length})</h2>
              <ul className={s.jobList}>
                {closedJobs.map((j) => (
                  <JobRow key={j.id} j={j} onEdit={() => open(j.id)} />
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <Drawer open={!!editing && (editing === 'new' || !!job)} onClose={close} title={job ? 'Edit role' : 'New role'} width={640}>
        {editing && (editing === 'new' || job) && (
          <JobForm key={editing} job={job} onSave={save} saving={saving} onCancel={close} onDelete={job && job.applications.total === 0 ? () => setConfirmDelete(true) : undefined} />
        )}
      </Drawer>

      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this role?"
        description="Nobody has applied, so nothing else is lost. It comes off the careers page straight away."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={remove}>
              Delete role
            </Button>
          </>
        }
      />
    </div>
  );
}

function JobRow({ j, onEdit }) {
  const closes = closesText(j.closesAt);
  const n = j.applications;
  return (
    <li className={s.jobRow}>
      <div className={s.jobMain}>
        <div className={s.badgeRow}>
          {j.open ? <Badge tone="success" size="sm">Open</Badge> : <Badge tone="outline" size="sm">{j.published ? 'Past closing date' : 'Closed'}</Badge>}
          <Badge size="sm">{j.typeLabel}</Badge>
          {closes && j.open && <span className={a.mutedSmall}>{closes}</span>}
        </div>
        <h3 className={s.jobTitle}>
          <button type="button" className={s.linkish} onClick={onEdit}>
            {j.title}
          </button>
        </h3>
        <p className={a.muted}>
          {j.department} · {j.location}
          {j.salaryRange ? ` · ${j.salaryRange}` : ''}
        </p>
      </div>
      <PrefetchLink to={`/admin/applicants?job=${j.id}`} className={s.jobCounts} aria-label={`${n.active} active applicants for ${j.title}${n.new ? `, ${n.new} new` : ''}`}>
        <strong>{n.active}</strong>
        <span>in progress</span>
        {n.new > 0 && (
          <Badge tone="gold" size="sm">
            {n.new} new
          </Badge>
        )}
      </PrefetchLink>
      <div className={s.jobActions}>
        <Button size="sm" variant="ghost" iconLeft={<Pencil size={14} />} onClick={onEdit}>
          Edit
        </Button>
        {j.open && (
          <Button size="sm" variant="ghost" iconLeft={<ExternalLink size={14} />} href={`/careers/${j.slug}`} target="_blank" rel="noreferrer">
            View
          </Button>
        )}
      </div>
    </li>
  );
}

function TalentPoolRow({ counts }) {
  return (
    <li className={s.jobRow} data-pool>
      <div className={s.jobMain}>
        <div className={s.badgeRow}>
          <Badge tone="accent" size="sm">
            Always open
          </Badge>
        </div>
        <h3 className={s.jobTitle}>Talent pool</h3>
        <p className={a.muted}>People who sent their work without a particular role in mind.</p>
      </div>
      <PrefetchLink to="/admin/applicants?job=talent-pool" className={s.jobCounts} aria-label={`${counts.active} people in the talent pool`}>
        <strong>{counts.active}</strong>
        <span>in progress</span>
        {counts.new > 0 && (
          <Badge tone="gold" size="sm">
            {counts.new} new
          </Badge>
        )}
      </PrefetchLink>
      <div className={s.jobActions} />
    </li>
  );
}
