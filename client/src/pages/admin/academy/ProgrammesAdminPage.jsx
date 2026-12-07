import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, Plus } from 'lucide-react';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, Drawer, EmptyState, Img, Skeleton } from '@/components/ui';
import { ProgrammeForm } from './ProgrammeForm';
import { useAcademyRefresh } from './shared';
import a from '../admin.module.scss';
import s from './academyAdmin.module.scss';

export default function ProgrammesAdminPage() {
  const navigate = useNavigate();
  const refresh = useAcademyRefresh();
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminProgrammes, queryFn: adminAcademyApi.programmes });

  const create = async (body) => {
    setSaving(true);
    try {
      const made = await adminAcademyApi.createProgramme(body);
      refresh();
      toast.success('Programme created', { description: 'Now add its lessons and assignments, then open a cohort.' });
      navigate(`/admin/programmes/${made.id}?tab=lessons`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={a.page}>
      <Seo title="Programmes" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Academy</p>
          <h1 className={a.title}>Programmes</h1>
          <p className={a.muted}>What we teach: the outline, the fee, the lessons and the rules for the certificate.</p>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setCreating(true)}>
          New programme
        </Button>
      </header>

      {isLoading && (
        <div className={s.progGrid}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={340} radius={12} />
          ))}
        </div>
      )}
      {isError && <EmptyState title="We couldn’t load the programmes" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.length && (
        <EmptyState icon={<BookOpen />} title="No programmes yet" description="Start with the outline and the fee. Lessons and cohorts come next." action={<Button onClick={() => setCreating(true)}>New programme</Button>} />
      )}
      {data?.length > 0 && (
        <ul className={s.progGrid}>
          {data.map((p) => (
            <li key={p.id}>
              <article className={s.progCard}>
                <Img src={p.coverImage?.url} alt="" ratio={16 / 9} sizes="(min-width: 1280px) 400px, (min-width: 768px) 50vw, 100vw" />
                <div className={s.progBody}>
                  <div className={s.badgeRow}>
                    {p.published ? <Badge tone="success" size="sm">Published</Badge> : <Badge tone="outline" size="sm">Draft</Badge>}
                    <Badge size="sm">{p.levelLabel}</Badge>
                    <Badge size="sm">{p.durationWeeks} weeks</Badge>
                  </div>
                  <h2 className={s.progTitle}>
                    <PrefetchLink to={`/admin/programmes/${p.id}`}>{p.title}</PrefetchLink>
                  </h2>
                  <p className={a.muted}>
                    {p.fee ? formatNaira(p.fee) : 'Free'}
                    {p.instalmentPlan.allowed && p.instalmentPlan.parts > 1 ? ` · ${p.instalmentPlan.parts} instalments` : ''} · {p.modeLabel}
                  </p>
                  <dl className={s.progStats}>
                    <div>
                      <dt>Lessons</dt>
                      <dd>{p.lessons}</dd>
                    </div>
                    <div>
                      <dt>Cohorts</dt>
                      <dd>{p.cohorts}</dd>
                    </div>
                    <div>
                      <dt>Students</dt>
                      <dd>{p.activeStudents}</dd>
                    </div>
                  </dl>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title="New programme" width={640}>
        {creating && <ProgrammeForm onSave={create} saving={saving} onCancel={() => setCreating(false)} />}
      </Drawer>
    </div>
  );
}
