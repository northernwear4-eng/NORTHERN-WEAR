import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ChevronDown, ClipboardList, History, Send } from 'lucide-react';
import { ACADEMY } from '@northwear/shared/constants';
import { learnApi, qk } from '@/lib/endpoints';
import { uploadFile } from '@/lib/upload';
import { assetUrl } from '@/lib/api';
import { dayMonth, longDate } from '@/lib/academy';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { Badge, Button, EmptyState, ImageUploader, Skeleton, Textarea } from '@/components/ui';
import { LessonText } from './LessonsTab';
import s from './workspace.module.scss';

function statusOf(a) {
  const sub = a.submission;
  if (!sub) return a.overdue ? { tone: 'gold', label: 'Not handed in' } : { tone: 'neutral', label: 'Not started' };
  if (sub.status === 'submitted') return { tone: 'outline', label: 'Awaiting grading' };
  if (sub.status === 'resubmit') return { tone: 'gold', label: 'Resubmit requested' };
  return { tone: 'success', label: `Graded ${sub.score}/${sub.maxScore}` };
}

export function AssignmentsTab({ id }) {
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.courseAssignments(id), queryFn: () => learnApi.assignments(id) });

  if (isLoading) return <Skeleton lines={5} />;
  if (isError) return <EmptyState compact title="We couldn’t load your assignments" action={<Button onClick={() => refetch()}>Try again</Button>} />;
  if (!data.length) return <EmptyState compact icon={<ClipboardList size={24} />} title="No assignments yet" description="Your tutor will add practicals as the course goes on." />;

  const toggle = (aid) => setParams((p) => {
    const out = new URLSearchParams(p);
    out.set('tab', 'assignments');
    if (out.get('open') === aid) out.delete('open');
    else out.set('open', aid);
    return out;
  }, { replace: true });

  return (
    <ol className={s.assignments}>
      {data.map((a) => (
        <AssignmentCard key={a.id} id={id} a={a} open={openId === a.id} onToggle={() => toggle(a.id)} />
      ))}
    </ol>
  );
}

function AssignmentCard({ id, a, open, onToggle }) {
  const ref = useRef(null);
  const st = statusOf(a);
  const sub = a.submission;
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open]);

  return (
    <li ref={ref} className={s.assignment} data-open={open || undefined}>
      <button type="button" className={s.assignmentHead} aria-expanded={open} aria-controls={`as-${a.id}`} onClick={onToggle}>
        <span className={s.assignmentWeek}>Week {a.week}</span>
        <span className={s.assignmentTitle}>
          {a.title}
          {a.isFinalProject && (
            <Badge tone="gold" size="sm">
              Final project
            </Badge>
          )}
        </span>
        <span className={s.assignmentStatus}>
          <Badge tone={st.tone} size="sm">
            {st.label}
          </Badge>
          <span className={a.overdue ? s.late : s.muted}>Due {dayMonth(a.dueDate)}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={s.chev} />
      </button>

      {open && (
        <div id={`as-${a.id}`} className={s.assignmentBody}>
          <LessonText text={a.brief} />

          <table className={s.rubric}>
            <caption className="visually-hidden">How it’s marked</caption>
            <thead>
              <tr>
                <th scope="col">Marked on</th>
                <th scope="col">{sub?.scores?.length ? 'Your score' : 'Out of'}</th>
              </tr>
            </thead>
            <tbody>
              {a.rubric.map((r) => {
                const got = sub?.scores?.find((x) => x.criterion === r.criterion);
                return (
                  <tr key={r.criterion}>
                    <td>{r.criterion}</td>
                    <td>{got ? `${got.score} / ${r.maxScore}` : r.maxScore}</td>
                  </tr>
                );
              })}
            </tbody>
            {sub?.score != null && (
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td>
                    {sub.score} / {sub.maxScore}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>

          {sub?.feedback && (
            <blockquote className={s.feedback} data-tone={sub.status}>
              <p className={s.feedbackLabel}>{sub.status === 'resubmit' ? 'Your tutor asked for another go' : 'Feedback from your tutor'}</p>
              <p>{sub.feedback}</p>
            </blockquote>
          )}

          {sub && (sub.status !== 'submitted' || !a.canSubmit) && (
            <div>
              <p className={s.subLabel}>
                {sub.status === 'resubmit' ? 'What you sent' : 'Your submission'} · {longDate(sub.submittedAt)}
                {sub.attempt > 1 ? ` · attempt ${sub.attempt}` : ''}
              </p>
              <Photos images={sub.images} />
              {sub.note && <p className={s.subNote}>“{sub.note}”</p>}
            </div>
          )}

          {a.canSubmit && <SubmitForm id={id} a={a} />}

          {sub?.history?.length > 0 && (
            <details className={s.history}>
              <summary>
                <History size={15} aria-hidden="true" /> Earlier attempts ({sub.history.length})
              </summary>
              {sub.history.map((h) => (
                <div key={h.attempt} className={s.historyItem}>
                  <p className={s.subLabel}>
                    Attempt {h.attempt} · {longDate(h.submittedAt)}
                    {h.score != null ? ` · ${h.score}/${h.maxScore}` : ''}
                  </p>
                  <Photos images={h.images} small />
                  {h.feedback && <p className={s.subNote}>Tutor: “{h.feedback}”</p>}
                </div>
              ))}
            </details>
          )}
        </div>
      )}
    </li>
  );
}

function Photos({ images, small }) {
  return (
    <ul className={s.photos} data-small={small || undefined}>
      {images.map((img, i) => (
        <li key={img.url + i}>
          <a href={assetUrl(img.url)} target="_blank" rel="noreferrer">
            <img src={assetUrl(img.url)} alt={`Photo ${i + 1}`} loading="lazy" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function SubmitForm({ id, a }) {
  const qc = useQueryClient();
  const sub = a.submission;
  const editing = sub?.status === 'submitted';
  const draft = usePersistentDraft(`submission:${a.id}`);
  // While waiting for grading, start from what was sent; for a resubmission, start fresh.
  const [photos, setPhotos] = useState(() => (editing ? sub.images.map((im) => ({ id: im.publicId || im.url, url: assetUrl(im.url), publicId: im.publicId })) : []));
  const [note, setNote] = useState(editing ? sub.note : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const restored = useRef(false);

  useEffect(() => {
    if (!draft.ready || restored.current) return;
    restored.current = true;
    if (draft.saved?.data?.note && !editing) setNote(draft.saved.data.note);
  }, [draft.ready, draft.saved, editing]);

  async function submit(e) {
    e.preventDefault();
    if (!photos.length) return setError('Add at least one photo of your work.');
    setError(null);
    setBusy(true);
    try {
      const ids = [];
      for (const p of photos) {
        if (p.publicId && !p.file) {
          ids.push(p.publicId);
          continue;
        }
        const params = await learnApi.signature(id);
        const up = await uploadFile(params, p.file, { onProgress: (pct) => setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, progress: pct } : x))) });
        setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, publicId: up.publicId, file: undefined, progress: 100 } : x)));
        ids.push(up.publicId);
      }
      await learnApi.submit(id, a.id, { images: ids, note: note.trim() || undefined });
      draft.clear();
      toast.success(editing ? 'Submission updated' : 'Handed in', { description: 'Your tutor will grade it and you’ll get an email.' });
      await Promise.all([qc.invalidateQueries({ queryKey: qk.courseAssignments(id) }), qc.invalidateQueries({ queryKey: qk.course(id), exact: true })]);
    } catch (err) {
      setError(err.fields?.images || err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={s.submitForm} onSubmit={submit} noValidate>
      <p className={s.subLabel}>{editing ? 'Change your submission (until it’s graded)' : sub?.status === 'resubmit' ? 'Send your new attempt' : 'Hand it in'}</p>
      <ImageUploader
        value={photos}
        onChange={setPhotos}
        maxFiles={ACADEMY.MAX_SUBMISSION_IMAGES}
        reorderable
        capture="environment"
        label="Add photos of your work"
        hint={`Front, back and the inside seams. Up to ${ACADEMY.MAX_SUBMISSION_IMAGES}; drag to change the order.`}
        disabled={busy}
      />
      <Textarea
        label="A note for your tutor"
        optional
        rows={3}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          draft.save({ note: e.target.value });
        }}
        placeholder="What was hard? What would you do differently?"
        maxLength={1500}
      />
      {error && (
        <p className={s.formError} role="alert">
          {error}
        </p>
      )}
      <div>
        <Button type="submit" loading={busy} iconLeft={<Send size={16} />}>
          {editing ? 'Update submission' : 'Submit'}
        </Button>
      </div>
    </form>
  );
}
