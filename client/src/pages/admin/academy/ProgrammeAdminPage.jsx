import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ClipboardCheck, ExternalLink, FileText, Flag, PencilRuler, PlayCircle, Plus, Users, Video } from 'lucide-react';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { cohortDates, formatSchedule } from '@/lib/academy';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, Drawer, EmptyState, Skeleton, Tabs } from '@/components/ui';
import { ConfirmDelete } from '../catalogue/shared';
import { ProgrammeForm } from './ProgrammeForm';
import { AssignmentForm, LessonForm } from './ContentForms';
import { COHORT_TONE, useAcademyRefresh } from './shared';
import cm from '../commerce.module.scss';
import s from './academyAdmin.module.scss';

const LESSON_ICON = { video: Video, reading: FileText, pattern: PencilRuler, live: PlayCircle };

/** Groups rows by week, keeping weeks in order. */
const byWeek = (rows) => {
  const map = new Map();
  for (const r of rows) map.set(r.week, [...(map.get(r.week) || []), r]);
  return [...map.entries()].sort((x, y) => x[0] - y[0]);
};

export default function ProgrammeAdminPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'details';
  const refresh = useAcademyRefresh();
  const { data: p, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminProgramme(id), queryFn: () => adminAcademyApi.programme(id) });

  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null); // { kind: 'lesson'|'assignment', item?, defaults? }
  const [confirm, setConfirm] = useState(null); // { kind, item }
  const [deleting, setDeleting] = useState(false);

  const setTab = (t) => {
    const next = new URLSearchParams(params);
    t === 'details' ? next.delete('tab') : next.set('tab', t);
    setParams(next, { replace: true });
  };

  const run = async (fn, message) => {
    setSaving(true);
    try {
      await fn();
      refresh();
      toast.success(message);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const saveDetails = (body) => run(() => adminAcademyApi.updateProgramme(id, body), 'Programme saved.');
  const saveLesson = (body) =>
    run(() => (editing.item ? adminAcademyApi.updateLesson(editing.item.id, body) : adminAcademyApi.createLesson(id, body)), editing.item ? 'Lesson saved.' : 'Lesson added.');
  const saveAssignment = (body) =>
    run(
      () => (editing.item ? adminAcademyApi.updateAssignment(editing.item.id, body) : adminAcademyApi.createAssignment(id, body)),
      editing.item ? 'Assignment saved.' : 'Assignment added.'
    );

  const doDelete = async () => {
    setDeleting(true);
    try {
      if (confirm.kind === 'programme') {
        await adminAcademyApi.removeProgramme(id);
        refresh();
        toast.success('Programme deleted.');
        navigate('/admin/programmes');
        return;
      }
      if (confirm.kind === 'lesson') await adminAcademyApi.removeLesson(confirm.item.id);
      else await adminAcademyApi.removeAssignment(confirm.item.id);
      refresh();
      toast.success(`${confirm.kind === 'lesson' ? 'Lesson' : 'Assignment'} deleted.`);
      setConfirm(null);
      setEditing(null);
    } catch (err) {
      toast.error(err.message);
      setConfirm(null);
    } finally {
      setDeleting(false);
    }
  };

  if (isLoading)
    return (
      <div className={cm.page}>
        <Skeleton width={260} height={40} />
        <Skeleton height={420} radius={12} style={{ marginTop: 24 }} />
      </div>
    );
  if (isError || !p) return <EmptyState title="We couldn’t load this programme" action={<Button onClick={() => refetch()}>Try again</Button>} />;

  const nextWeek = (rows) => (rows.length ? Math.max(...rows.map((r) => r.week)) : 1);

  const lessons = (
    <div className={s.weeks}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <p className={cm.muted}>Students see these week by week. A lesson is “done” when they tick it, or finish the video.</p>
        <Button size="sm" iconLeft={<Plus size={15} />} onClick={() => setEditing({ kind: 'lesson', defaults: { week: nextWeek(p.lessons), order: p.lessons.length } })}>
          Add lesson
        </Button>
      </div>
      {!p.lessons.length && <EmptyState compact icon={<Video />} title="No lessons yet" description="Add the first week’s video, reading or pattern." />}
      {byWeek(p.lessons).map(([week, rows]) => {
        const outline = p.curriculum?.find((w) => w.week === week);
        return (
          <section key={week} className={s.week} aria-labelledby={`wk-${week}`}>
            <div className={s.weekHead}>
              <h3 id={`wk-${week}`}>
                Week {week} {outline && <span>· {outline.title}</span>}
              </h3>
              <Button size="sm" variant="ghost" iconLeft={<Plus size={14} />} onClick={() => setEditing({ kind: 'lesson', defaults: { week, order: rows.length } })}>
                Add
              </Button>
            </div>
            <ul className={s.rows}>
              {rows.map((l) => {
                const Icon = LESSON_ICON[l.type] || FileText;
                return (
                  <li key={l.id}>
                    <button type="button" className={s.rowBtn} onClick={() => setEditing({ kind: 'lesson', item: l })}>
                      <Icon size={18} aria-hidden="true" />
                      <span className={s.rowTitle}>
                        <strong>{l.title}</strong>
                        <small>
                          {l.typeLabel}
                          {l.durationMin ? ` · ${l.durationMin} min` : ''}
                          {l.attachments?.length ? ` · ${l.attachments.length} download${l.attachments.length > 1 ? 's' : ''}` : ''}
                        </small>
                      </span>
                      <span className={cm.mutedSmall}>Edit</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );

  const assignments = (
    <div className={s.weeks}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <p className={cm.muted}>Practicals students photograph and hand in. Mark one as the final project if the certificate needs it.</p>
        <Button size="sm" iconLeft={<Plus size={15} />} onClick={() => setEditing({ kind: 'assignment', defaults: { week: nextWeek(p.assignments) } })}>
          Add assignment
        </Button>
      </div>
      {!p.assignments.length ? (
        <EmptyState compact icon={<ClipboardCheck />} title="No assignments yet" />
      ) : (
        <section className={s.week}>
          <ul className={s.rows} style={{ marginTop: -1 }}>
            {p.assignments.map((x) => (
              <li key={x.id}>
                <button type="button" className={s.rowBtn} onClick={() => setEditing({ kind: 'assignment', item: x })}>
                  {x.isFinalProject ? <Flag size={18} aria-hidden="true" /> : <ClipboardCheck size={18} aria-hidden="true" />}
                  <span className={s.rowTitle}>
                    <strong>
                      Week {x.week}: {x.title}
                    </strong>
                    <small>
                      {x.rubric.length} criteria · out of {x.rubric.reduce((t, r) => t + r.maxScore, 0)} · due {x.dueOffsetDays} days into the week
                    </small>
                  </span>
                  <span className={s.badgeRow}>
                    {x.isFinalProject && <Badge tone="gold" size="sm">Final project</Badge>}
                    {x.isPractical && <Badge size="sm">Practical</Badge>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  const cohorts = (
    <div className={s.weeks}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <p className={cm.muted}>Each cohort is one intake: its dates, timetable, seats and tutors.</p>
        <Button size="sm" iconLeft={<Plus size={15} />} to={`/admin/cohorts?new=${p.id}`}>
          New cohort
        </Button>
      </div>
      {!p.cohorts.length ? (
        <EmptyState compact icon={<Users />} title="No cohorts yet" />
      ) : (
        <ul className={cm.miniList}>
          {p.cohorts.map((co) => (
            <li key={co.id}>
              <span className={cm.stack}>
                <PrefetchLink to={`/admin/cohorts/${co.id}`}>{co.name}</PrefetchLink>
                <span className={cm.mutedSmall}>
                  {cohortDates(co)} · {formatSchedule(co.schedule)}
                </span>
              </span>
              <span className={s.badgeRow}>
                <span className={cm.mutedSmall}>
                  {co.enrolledCount}/{co.capacity}
                </span>
                <Badge tone={COHORT_TONE[co.status]} size="sm">
                  {co.statusLabel}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className={cm.page}>
      <Seo title={p.title} noindex />
      <PrefetchLink to="/admin/programmes" className={cm.back}>
        <ArrowLeft size={16} aria-hidden="true" /> Programmes
      </PrefetchLink>
      <header className={cm.head}>
        <div>
          <p className={cm.eyebrow}>Programme</p>
          <h1 className={cm.title}>
            {p.title} {p.published ? <Badge tone="success">Published</Badge> : <Badge tone="outline">Draft</Badge>}
          </h1>
        </div>
        <Button variant="secondary" href={`/academy/${p.slug}`} target="_blank" rel="noreferrer" iconLeft={<ExternalLink size={15} />}>
          View page
        </Button>
      </header>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'details', label: 'Details', content: <ProgrammeForm key={p.updatedAt} programme={p} onSave={saveDetails} saving={saving} onDelete={() => setConfirm({ kind: 'programme' })} /> },
          { id: 'lessons', label: 'Lessons', count: p.lessons.length, content: lessons },
          { id: 'assignments', label: 'Assignments', count: p.assignments.length, content: assignments },
          { id: 'cohorts', label: 'Cohorts', count: p.cohorts.length, content: cohorts },
        ]}
      />

      <Drawer
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.item ? editing.item.title : editing?.kind === 'lesson' ? 'New lesson' : 'New assignment'}
        width={600}
      >
        {editing?.kind === 'lesson' && (
          <LessonForm
            key={editing.item?.id || 'new'}
            lesson={editing.item}
            defaults={editing.defaults}
            onSave={saveLesson}
            saving={saving}
            onCancel={() => setEditing(null)}
            onDelete={() => setConfirm({ kind: 'lesson', item: editing.item })}
          />
        )}
        {editing?.kind === 'assignment' && (
          <AssignmentForm
            key={editing.item?.id || 'new'}
            assignment={editing.item}
            defaults={editing.defaults}
            onSave={saveAssignment}
            saving={saving}
            onCancel={() => setEditing(null)}
            onDelete={() => setConfirm({ kind: 'assignment', item: editing.item })}
          />
        )}
      </Drawer>

      <ConfirmDelete
        open={!!confirm}
        onClose={() => setConfirm(null)}
        loading={deleting}
        onConfirm={doDelete}
        name={confirm?.kind === 'programme' ? p.title : confirm?.item?.title}
        consequence={
          confirm?.kind === 'programme'
            ? 'It comes off the Academy page. Past cohorts and certificates are kept. If students are on it now, unpublish it instead.'
            : confirm?.kind === 'lesson'
              ? 'Students lose it from their workspace, and it stops counting towards their progress.'
              : 'Only possible before anyone has handed it in.'
        }
      />
    </div>
  );
}
