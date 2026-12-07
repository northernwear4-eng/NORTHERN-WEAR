import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ClipboardCheck, Flag, RotateCcw } from 'lucide-react';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Badge, Button, Drawer, EmptyState, Select, Skeleton, Table, Tabs, Textarea } from '@/components/ui';
import { Seo } from '@/components/layout/Seo';
import { SUB_TONE, useAcademyRefresh, waitingFor } from './shared';
import cm from '../commerce.module.scss';
import s from './academyAdmin.module.scss';

const QUEUES = [
  { id: 'submitted', label: 'To grade' },
  { id: 'resubmit', label: 'Sent back' },
  { id: 'graded', label: 'Graded' },
];
const DRAFT = (id) => `nw-draft:grade:${id}`;
const pctOf = (score, max) => (max ? Math.round((score / max) * 100) : 0);

/** Scoring a piece of work: photos, the student's note, the rubric, feedback. */
function GradeForm({ id, onGraded }) {
  const refresh = useAcademyRefresh();
  const { data: sub, isLoading, isError, refetch } = useQuery({ queryKey: ['admin', 'academy', 'submission', id], queryFn: () => adminAcademyApi.submission(id) });
  const [scores, setScores] = useState({});
  const [feedback, setFeedback] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null);
  const ready = useRef(false);

  // Start from a saved draft, or the existing grade if it's being revisited.
  useEffect(() => {
    if (!sub || ready.current) return;
    ready.current = true;
    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT(id)));
    } catch {
      /* ignore */
    }
    if (draft) {
      setScores(draft.scores || {});
      setFeedback(draft.feedback || '');
    } else if (sub.scores?.length) {
      setScores(Object.fromEntries(sub.scores.map((x) => [x.criterion, String(x.score)])));
      setFeedback(sub.feedback || '');
    }
  }, [sub, id]);

  // Autosave while marking, so a dropped connection or closed tab loses nothing.
  useEffect(() => {
    if (!ready.current) return undefined;
    const t = setTimeout(() => {
      try {
        if (Object.keys(scores).length || feedback) localStorage.setItem(DRAFT(id), JSON.stringify({ scores, feedback }));
      } catch {
        /* storage full or private mode */
      }
    }, 500);
    return () => clearTimeout(t);
  }, [scores, feedback, id]);

  if (isLoading)
    return (
      <div className={cm.drawerBody}>
        <Skeleton height={200} />
        <Skeleton height={160} />
      </div>
    );
  if (isError || !sub) return <EmptyState compact title="We couldn’t load this work" action={<Button size="sm" onClick={() => refetch()}>Try again</Button>} />;

  const rubric = sub.assignment?.rubric || [];
  const max = rubric.reduce((t, r) => t + r.maxScore, 0);
  const total = rubric.reduce((t, r) => t + (Number(scores[r.criterion]) || 0), 0);
  const pct = pctOf(total, max);

  const submit = async (decision) => {
    const errs = {};
    rubric.forEach((r) => {
      const v = scores[r.criterion];
      if (v === undefined || v === '') errs[r.criterion] = 'Score this';
      else if (Number(v) < 0 || Number(v) > r.maxScore) errs[r.criterion] = `0 to ${r.maxScore}`;
    });
    if (feedback.trim().length < 2) errs.feedback = decision === 'resubmit' ? 'Tell them what to change' : 'Leave the student a line of feedback';
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.querySelector('[data-grade-error="true"]')?.focus();
      return;
    }
    setBusy(decision);
    try {
      const res = await adminAcademyApi.grade(id, { scores: rubric.map((r) => ({ criterion: r.criterion, score: Number(scores[r.criterion]) })), feedback: feedback.trim(), decision });
      localStorage.removeItem(DRAFT(id));
      refresh();
      toast.success(decision === 'resubmit' ? `Sent back to ${sub.student.name}` : `${sub.student.name}: ${total}/${max}`, {
        description: res.certificateIssued ? `That was the last requirement. Certificate ${res.certificateIssued} has been issued and emailed.` : 'They’ve been emailed the feedback.',
      });
      onGraded();
    } catch (err) {
      if (err.fields) {
        const mapped = {};
        for (const [k, v] of Object.entries(err.fields)) {
          const m = k.match(/^scores\.(\d+)\.score$/);
          if (m && rubric[m[1]]) mapped[rubric[m[1]].criterion] = v;
          else mapped[k] = v;
        }
        setErrors(mapped);
      } else toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={cm.drawerBody}>
      <div className={s.badgeRow}>
        <Badge tone={SUB_TONE[sub.status]}>{sub.statusLabel}</Badge>
        {sub.assignment?.isFinalProject && (
          <Badge tone="gold" icon={<Flag size={12} />}>
            Final project
          </Badge>
        )}
        {sub.attempt > 1 && <Badge>Attempt {sub.attempt}</Badge>}
      </div>
      <p className={cm.muted}>
        {sub.student.name} · {sub.cohort?.name} · handed in {formatDate(sub.submittedAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
      </p>

      <div className={s.photoGrid}>
        {sub.images.map((img, i) => (
          <a key={img.url} href={assetUrl(img.url)} target="_blank" rel="noreferrer" aria-label={`Photo ${i + 1} of ${sub.images.length}, opens full size`}>
            <img src={assetUrl(img.url)} alt="" loading="lazy" />
          </a>
        ))}
      </div>
      {sub.note && <p className={s.studentNote}>{sub.note}</p>}

      {sub.history?.length > 0 && (
        <details className={s.history}>
          <summary>Earlier attempts ({sub.history.length})</summary>
          {sub.history.map((h) => (
            <div key={h.attempt} style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
              <p className={cm.mutedSmall}>
                Attempt {h.attempt} · {h.score != null ? `${h.score}/${h.maxScore}` : 'not scored'}
              </p>
              {h.feedback && <p className={s.studentNote}>{h.feedback}</p>}
              <div className={s.photoGrid}>
                {h.images.map((img) => (
                  <a key={img.url} href={assetUrl(img.url)} target="_blank" rel="noreferrer" aria-label="Earlier photo, opens full size">
                    <img src={assetUrl(img.url)} alt="" loading="lazy" />
                  </a>
                ))}
              </div>
            </div>
          ))}
        </details>
      )}

      <section className={cm.panel} aria-labelledby="rubric-title">
        <p id="rubric-title" className={cm.subhead}>
          Marking
        </p>
        <ul className={s.scoreList}>
          {rubric.map((r) => (
            <li key={r.criterion}>
              <label htmlFor={`score-${r.criterion}`}>
                {r.criterion}
                {errors[r.criterion] && (
                  <span className={cm.mutedSmall} style={{ color: 'var(--color-danger)', display: 'block' }}>
                    {errors[r.criterion]}
                  </span>
                )}
              </label>
              <span className={s.scoreInput}>
                <input
                  id={`score-${r.criterion}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={r.maxScore}
                  value={scores[r.criterion] ?? ''}
                  aria-invalid={!!errors[r.criterion] || undefined}
                  data-grade-error={!!errors[r.criterion] || undefined}
                  onChange={(e) => setScores((x) => ({ ...x, [r.criterion]: e.target.value }))}
                />
                <span>/ {r.maxScore}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className={s.totalLine}>
          <span>Total</span>
          <span>
            {total}/{max} · {pct}%
          </span>
        </p>
      </section>

      <Textarea
        label="Feedback"
        hint="What went well, and one thing to work on. The student sees this."
        rows={5}
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        error={errors.feedback}
        data-grade-error={!!errors.feedback || undefined}
      />

      <div className={s.gradeFoot}>
        <Button variant="secondary" iconLeft={<RotateCcw size={15} />} loading={busy === 'resubmit'} disabled={!!busy} onClick={() => submit('resubmit')}>
          Ask for changes
        </Button>
        <Button loading={busy === 'graded'} disabled={!!busy} onClick={() => submit('graded')}>
          {sub.status === 'graded' ? 'Update grade' : 'Grade'}
        </Button>
      </div>
    </div>
  );
}

export default function GradingPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || 'submitted';
  const cohort = params.get('cohort') || undefined;
  const open = params.get('submission');
  const page = Number(params.get('page') || 1);

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    if (!['page', 'submission'].includes(k)) next.delete('page');
    setParams(next, { replace: k === 'submission' && !!v && !!params.get('submission') });
  };

  // Oldest first in the queue: fair to whoever handed in first.
  const query = useMemo(() => ({ status, cohort, page, limit: 25, sort: status === 'graded' ? '-gradedAt' : 'submittedAt' }), [status, cohort, page]);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminSubmissions(query), queryFn: () => adminAcademyApi.submissions(query), placeholderData: keepPreviousData });
  const counts = useQuery({
    queryKey: qk.adminSubmissions({ counts: true, cohort }),
    queryFn: async () => {
      const [a, b] = await Promise.all(['submitted', 'resubmit'].map((st) => adminAcademyApi.submissions({ status: st, cohort, limit: 1 })));
      return { submitted: a.meta.total, resubmit: b.meta.total };
    },
  });
  const cohorts = useQuery({ queryKey: qk.adminCohorts({}), queryFn: () => adminAcademyApi.cohorts({}) });

  const rows = data?.data || [];
  const next = () => {
    // After grading, open the next piece in the queue, or close if that was the last.
    const i = rows.findIndex((r) => r.id === open);
    const after = status === 'submitted' ? rows.filter((r, j) => j !== i && r.status === 'submitted' && j > i)[0] || rows.find((r) => r.id !== open && r.status === 'submitted') : null;
    setParam('submission', after?.id || null);
    if (!after && status === 'submitted') toast('That’s the queue cleared.', { description: 'Nothing else is waiting to be graded.' });
  };

  const columns = [
    {
      key: 'student',
      header: 'Student',
      cell: (r) => (
        <span className={cm.stack}>
          <span className={cm.strong}>{r.student.name}</span>
          <span className={cm.mutedSmall}>{r.cohort?.name}</span>
        </span>
      ),
    },
    {
      key: 'assignment',
      header: 'Work',
      cell: (r) => (
        <span className={cm.stack}>
          <span>
            Week {r.assignment?.week}: {r.assignment?.title}
          </span>
          <span className={s.badgeRow}>
            {r.assignment?.isFinalProject && <Badge tone="gold" size="sm">Final project</Badge>}
            {r.attempt > 1 && <Badge size="sm">Attempt {r.attempt}</Badge>}
            <span className={cm.mutedSmall}>
              {r.images.length} photo{r.images.length === 1 ? '' : 's'}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'submittedAt',
      header: status === 'graded' ? 'Graded' : 'Handed in',
      cell: (r) => (status === 'graded' ? formatDate(r.gradedAt) : <span className={status === 'submitted' && Date.now() - new Date(r.submittedAt) > 3 * 86_400_000 ? s.warnText : undefined}>{waitingFor(r.submittedAt)}</span>),
    },
    {
      key: 'score',
      header: 'Score',
      align: 'right',
      cell: (r) => (r.score != null && status !== 'submitted' ? `${r.score}/${r.maxScore}` : <Badge tone={SUB_TONE[r.status]} size="sm">{r.statusLabel}</Badge>),
    },
  ];

  const table = isError ? (
    <EmptyState title="We couldn’t load the work" action={<Button onClick={() => refetch()}>Try again</Button>} />
  ) : (
    <Table
      caption="Submissions"
      columns={columns}
      rows={rows}
      loading={isLoading}
      onRowClick={(r) => setParam('submission', r.id)}
      empty={
        <EmptyState
          compact
          icon={<ClipboardCheck />}
          title={status === 'submitted' ? 'Nothing waiting. Well done.' : status === 'resubmit' ? 'Nothing sent back' : 'Nothing graded yet'}
          description={status === 'submitted' ? 'New work appears here the moment a student hands it in.' : undefined}
        />
      }
      pagination={data && { ...data.meta, onPageChange: (p) => setParam('page', String(p)) }}
    />
  );

  const openRow = rows.find((r) => r.id === open);

  return (
    <div className={cm.page}>
      <Seo title="Grading" noindex />
      <header className={cm.head}>
        <div>
          <p className={cm.eyebrow}>Academy</p>
          <h1 className={cm.title}>Grading</h1>
          <p className={cm.muted}>Oldest first. Scores and feedback are emailed to the student, and a certificate goes out automatically when the last requirement is met.</p>
        </div>
      </header>
      <div className={cm.filters}>
        <Select aria-label="Cohort" placeholder="All my cohorts" value={cohort || ''} onChange={(e) => setParam('cohort', e.target.value)} options={(cohorts.data || []).map((c) => ({ value: c.id, label: `${c.programme?.title}: ${c.name}` }))} />
      </div>
      <Tabs
        className={s.queueTabs}
        value={status}
        onChange={(v) => setParam('status', v === 'submitted' ? null : v)}
        items={QUEUES.map((q) => ({ ...q, count: q.id === 'graded' ? undefined : counts.data?.[q.id], content: q.id === status ? table : null }))}
      />
      <Drawer
        open={!!open}
        onClose={() => setParam('submission', null)}
        title={openRow ? `${openRow.student.name}: ${openRow.assignment?.title}` : 'Grade work'}
        width={620}
      >
        {open && <GradeForm key={open} id={open} onGraded={next} />}
      </Drawer>
    </div>
  );
}
