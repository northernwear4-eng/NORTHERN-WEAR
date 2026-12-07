import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BadgeCheck, Briefcase, Images, Mail } from 'lucide-react';
import { adminCareersApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { Seo } from '@/components/layout/Seo';
import { Kanban } from '@/components/admin/Kanban';
import { Button, Checkbox, EmptyState, Select, Skeleton } from '@/components/ui';
import { ApplicantDrawer } from './ApplicantDrawer';
import { HireModal } from './HireModal';
import { StageEmailsModal } from './StageEmailsModal';
import { PIPELINE_COLUMNS, StarsView, daysIn } from './shared';
import { useMoveApplication } from './useMoveApplication';
import a from '../admin.module.scss';
import s from './careersAdmin.module.scss';

const NOTIFY_KEY = 'nw-ats-notify';
const readNotify = () => {
  try {
    return localStorage.getItem(NOTIFY_KEY) !== 'off';
  } catch {
    return true;
  }
};

function Card({ app, showJob }) {
  return (
    <div className={s.appCard}>
      <div className={s.appThumb}>{app.thumb ? <img src={assetUrl(app.thumb)} alt="" loading="lazy" draggable={false} /> : <Images size={18} aria-hidden="true" />}</div>
      <div className={s.appBody}>
        <p className={s.appName}>
          {app.name}
          {app.verifiedGraduate && <BadgeCheck size={14} className={s.verifiedIcon} aria-label="Verified Graduate" />}
          {app.flagged && <AlertTriangle size={14} className={s.flagIcon} aria-label="Certificate needs checking" />}
        </p>
        {showJob && <p className={s.appJob}>{app.job?.title || 'Talent pool'}</p>}
        <p className={s.appMeta}>
          {app.yearsExperience != null && <span>{app.yearsExperience} {app.yearsExperience === 1 ? "yr" : "yrs"}</span>}
          <span>{app.photos} photos</span>
          <span title="Time in this stage">{daysIn(app.movedAt)}</span>
        </p>
        <StarsView value={app.rating} />
      </div>
    </div>
  );
}

export default function PipelinePage() {
  const [params, setParams] = useSearchParams();
  const job = params.get('job') || '';
  const verified = params.get('verified') === '1';
  const openId = params.get('applicant');
  const [notify, setNotify] = useState(readNotify);
  const [hiring, setHiring] = useState(null);
  const [emails, setEmails] = useState(false);
  const move = useMoveApplication();

  const query = useMemo(() => ({ ...(job ? { job } : {}), ...(verified ? { verified: true } : {}) }), [job, verified]);
  const jobs = useQuery({ queryKey: qk.adminJobs, queryFn: adminCareersApi.jobs, staleTime: 60_000 });
  const board = useQuery({ queryKey: qk.adminCareersBoard(query), queryFn: () => adminCareersApi.board(query), refetchInterval: 60_000 });

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const onMove = useCallback(
    (app, status) => {
      if (status === 'hired') return setHiring(app); // hiring sets up their staff account, so it asks first
      move.mutate({ app, status, notify });
    },
    [move, notify]
  );

  const rows = board.data || [];
  const active = rows.filter((r) => !['hired', 'rejected'].includes(r.status)).length;
  const jobOptions = [
    ...(jobs.data?.jobs || []).map((j) => ({ value: j.id, label: `${j.title}${j.open ? '' : ' (closed)'}` })),
    { value: 'talent-pool', label: 'Talent pool' },
  ];

  return (
    <div className={a.page}>
      <Seo title="Applicants" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>People</p>
          <h1 className={a.title}>Applicants</h1>
          <p className={a.muted}>
            {board.data ? `${active} in progress. ` : ''}Drag a card to move it along, or open it to see their work.
          </p>
        </div>
        <div className={s.headActions}>
          <Button variant="secondary" iconLeft={<Mail size={16} />} onClick={() => setEmails(true)}>
            Stage emails
          </Button>
          <Button to="/admin/jobs" variant="ghost" iconLeft={<Briefcase size={16} />}>
            Jobs
          </Button>
        </div>
      </header>

      <div className={s.boardTools}>
        <Select label="Role" value={job} onChange={(e) => setParam('job', e.target.value)} placeholder="All roles" options={jobOptions} className={s.jobFilter} />
        <Checkbox label="Verified Graduates only" checked={verified} onChange={(e) => setParam('verified', e.target.checked ? '1' : '')} />
        <Checkbox
          label="Email applicants when I move them"
          checked={notify}
          onChange={(e) => {
            setNotify(e.target.checked);
            try {
              localStorage.setItem(NOTIFY_KEY, e.target.checked ? 'on' : 'off');
            } catch {
              /* private mode */
            }
          }}
        />
      </div>

      {board.isLoading && (
        <div className={s.boardSkeleton}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} height={360} radius={12} />
          ))}
        </div>
      )}
      {board.isError && <EmptyState title="We couldn’t load the pipeline" action={<Button onClick={() => board.refetch()}>Try again</Button>} />}
      {board.data && !rows.length && !job && !verified && (
        <EmptyState icon={<Briefcase />} title="No applicants yet" description="When people apply on the careers page, they land in the first column here." action={<Button to="/admin/jobs">See the roles</Button>} />
      )}
      {board.data && (rows.length > 0 || job || verified) && (
        <Kanban
          columns={PIPELINE_COLUMNS}
          items={rows}
          columnOf={(r) => r.status}
          labelOf={(r) => r.name}
          noun="applicants"
          renderCard={(r) => <Card app={r} showJob={!job} />}
          onOpen={(r) => setParam('applicant', r.id)}
          onMove={onMove}
          moveTargets={(r) => (r.status === 'hired' ? [] : PIPELINE_COLUMNS.map((c) => c.id))}
        />
      )}

      <ApplicantDrawer id={openId} onClose={() => setParam('applicant', '')} onHire={(app) => setHiring(app)} notify={notify} />
      <HireModal app={hiring} onClose={() => setHiring(null)} />
      <StageEmailsModal open={emails} onClose={() => setEmails(false)} />
    </div>
  );
}
