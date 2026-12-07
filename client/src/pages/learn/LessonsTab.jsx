import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, Download, FileText, Lock, Paperclip, PlayCircle, Radio, RotateCcw, Scissors } from 'lucide-react';
import { learnApi, qk } from '@/lib/endpoints';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import s from './workspace.module.scss';

const TYPE_ICON = { video: PlayCircle, reading: BookOpen, pattern: Scissors, live: Radio };
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/** Saves completion and video position, updating the lesson list in place. */
function useLessonProgress(id) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lessonId, ...body }) => learnApi.progress(id, lessonId, body),
    onMutate: async ({ lessonId, completed, position }) => {
      await qc.cancelQueries({ queryKey: qk.lessons(id) });
      const prev = qc.getQueryData(qk.lessons(id));
      if (prev)
        qc.setQueryData(qk.lessons(id), {
          ...prev,
          weeks: prev.weeks.map((w) => ({
            ...w,
            lessons: w.lessons.map((l) => (l.id === lessonId ? { ...l, ...(completed !== undefined ? { completed } : {}), ...(position !== undefined ? { position } : {}) } : l)),
          })),
        });
      return { prev };
    },
    onError: (err, vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(qk.lessons(id), ctx.prev);
      if (vars.completed !== undefined) toast.error('We couldn’t save that', { description: err.message });
    },
    onSuccess: (_d, vars) => {
      if (vars.completed !== undefined) {
        qc.invalidateQueries({ queryKey: qk.course(id), exact: true });
        qc.invalidateQueries({ queryKey: qk.courses });
      }
    },
  });
}

export function LessonsTab({ id, course, onPay }) {
  const [params, setParams] = useSearchParams();
  const lessonId = params.get('lesson');
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.lessons(id), queryFn: () => learnApi.lessons(id) });
  const flat = useMemo(() => data?.weeks.flatMap((w) => w.lessons) || [], [data]);

  if (isLoading) return <Skeleton lines={6} />;
  if (isError) return <EmptyState compact title="We couldn’t load the lessons" action={<Button onClick={() => refetch()}>Try again</Button>} />;

  const open = (lid) => setParams({ tab: 'lessons', ...(lid ? { lesson: lid } : {}) });
  const idx = flat.findIndex((l) => l.id === lessonId);
  if (idx >= 0) return <LessonView key={lessonId} id={id} lesson={flat[idx]} prev={flat[idx - 1]} next={flat[idx + 1]} onOpen={open} onPay={onPay} />;

  return <WeekList weeks={data.weeks} currentWeek={data.currentWeek || course.week} limited={data.limited} onOpen={open} onPay={onPay} />;
}

function WeekList({ weeks, currentWeek, limited, onOpen, onPay }) {
  // Open the current week (and any with unfinished lessons before it) by default.
  const [open, setOpen] = useState(() => new Set(weeks.filter((w) => w.week === currentWeek || (w.week < currentWeek && w.lessons.some((l) => !l.completed))).map((w) => w.week).concat(currentWeek ? [] : [weeks[0]?.week])));
  const toggle = (w) =>
    setOpen((prev) => {
      const n = new Set(prev);
      n.has(w) ? n.delete(w) : n.add(w);
      return n;
    });

  return (
    <div className={s.lessonsWrap}>
      {limited && (
        <p className={s.softLock}>
          <Lock size={16} aria-hidden="true" /> Lessons you haven’t started are waiting for your instalment. Finished lessons stay open.{' '}
          <button type="button" className={s.textLink} onClick={onPay}>
            Pay now
          </button>
        </p>
      )}
      <ol className={s.weekList}>
        {weeks.map((w) => {
          const done = w.lessons.filter((l) => l.completed).length;
          const expanded = open.has(w.week);
          const panel = `wk-${w.week}`;
          return (
            <li key={w.week} className={s.weekItem} data-current={w.week === currentWeek || undefined}>
              <button type="button" className={s.weekHead} aria-expanded={expanded} aria-controls={panel} onClick={() => toggle(w.week)}>
                <span className={s.weekLabel}>
                  Week {w.week}
                  {w.week === currentWeek && <span className={s.nowPill}>This week</span>}
                </span>
                <span className={s.weekTitle}>{w.title}</span>
                <span className={s.weekCount} data-done={done === w.lessons.length || undefined}>
                  {done === w.lessons.length ? <Check size={15} aria-hidden="true" /> : null}
                  {done}/{w.lessons.length}
                </span>
                <ChevronDown size={18} aria-hidden="true" className={s.chev} />
              </button>
              <ul id={panel} className={s.lessonList} hidden={!expanded}>
                {w.lessons.map((l) => {
                  const Icon = TYPE_ICON[l.type] || FileText;
                  return (
                    <li key={l.id}>
                      <button type="button" className={s.lessonRow} data-done={l.completed || undefined} onClick={() => onOpen(l.id)}>
                        <span className={s.lessonIcon}>{l.completed ? <Check size={16} aria-hidden="true" /> : <Icon size={16} aria-hidden="true" />}</span>
                        <span className={s.lessonName}>
                          {l.title}
                          <span className={s.lessonMeta}>
                            {l.typeLabel}
                            {l.durationMin ? ` · ${l.durationMin} min` : ''}
                            {l.type === 'video' && l.position > 5 && !l.completed ? ` · stopped at ${mmss(l.position)}` : ''}
                          </span>
                        </span>
                        {l.locked && <Lock size={15} aria-label="Waiting for payment" className={s.lockIcon} />}
                        {l.completed && <span className="visually-hidden">Completed</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function LessonView({ id, lesson, prev, next, onOpen, onPay }) {
  const progress = useLessonProgress(id);
  const [downloading, setDownloading] = useState(false);
  const headingRef = useRef(null);
  useEffect(() => {
    headingRef.current?.focus();
    progress.mutate({ lessonId: lesson.id, position: lesson.position || 0 }); // remembers where they are
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  const markDone = (completed = true) => progress.mutate({ lessonId: lesson.id, completed });

  return (
    <article className={s.lesson} aria-labelledby="lesson-title">
      <button type="button" className={s.back} onClick={() => onOpen(null)}>
        <ArrowLeft size={16} aria-hidden="true" /> All lessons
      </button>
      <p className={s.eyebrow}>
        Week {lesson.week} · {lesson.typeLabel}
        {lesson.durationMin ? ` · ${lesson.durationMin} min` : ''}
      </p>
      <h2 id="lesson-title" ref={headingRef} tabIndex={-1} className={s.lessonTitle}>
        {lesson.title}
      </h2>

      {lesson.locked ? (
        <div className={s.lockCard}>
          <Lock size={22} aria-hidden="true" />
          <div>
            <p>
              <strong>This lesson opens when your instalment is paid.</strong>
            </p>
            <p className={s.muted}>Everything you’ve finished stays open, and you’re still welcome in class. If paying is hard right now, talk to us. We’ll find a way.</p>
          </div>
          <Button onClick={onPay}>Pay now</Button>
        </div>
      ) : (
        <>
          {lesson.videoUrl && <VideoPlayer key={lesson.id} lesson={lesson} onPosition={(position) => progress.mutate({ lessonId: lesson.id, position })} onEnded={() => !lesson.completed && (markDone(true), toast.success('Lesson complete'))} />}
          <LessonText text={lesson.content} />
          {(lesson.hasPatternSheet || lesson.attachments.length > 0) && (
            <div className={s.downloads}>
              {lesson.hasPatternSheet && (
                <Button
                  variant="secondary"
                  iconLeft={<Download size={16} />}
                  loading={downloading}
                  onClick={async () => {
                    setDownloading(true);
                    try {
                      await learnApi.patternSheet(id, lesson);
                    } catch (err) {
                      toast.error(err.message);
                    } finally {
                      setDownloading(false);
                    }
                  }}
                >
                  Pattern sheet (PDF)
                </Button>
              )}
              {lesson.attachments.map((a) => (
                <Button key={a.url} href={a.url} target="_blank" rel="noreferrer" variant="ghost" iconLeft={<Paperclip size={16} />}>
                  {a.name}
                </Button>
              ))}
            </div>
          )}
        </>
      )}

      <div className={s.lessonFoot}>
        {!lesson.locked &&
          (lesson.completed ? (
            <Button variant="ghost" iconLeft={<Check size={16} />} onClick={() => markDone(false)} aria-pressed="true">
              Completed · undo
            </Button>
          ) : (
            <Button iconLeft={<Check size={16} />} onClick={() => markDone(true)} aria-pressed="false">
              Mark as complete
            </Button>
          ))}
        <span className={s.spacer} />
        {prev && (
          <Button variant="ghost" iconLeft={<ArrowLeft size={16} />} onClick={() => onOpen(prev.id)} aria-label={`Previous: ${prev.title}`}>
            Previous
          </Button>
        )}
        {next && (
          <Button
            variant={lesson.completed ? 'primary' : 'secondary'}
            iconRight={<ArrowRight size={16} />}
            onClick={() => onOpen(next.id)}
            aria-label={`Next: ${next.title}`}
          >
            Next
          </Button>
        )}
      </div>
    </article>
  );
}

/** HTML5 video that picks up where the student stopped, saving every 10 seconds and on pause. */
function VideoPlayer({ lesson, onPosition, onEnded }) {
  const ref = useRef(null);
  const lastSaved = useRef(lesson.position || 0);
  // The element is gone by the time an unmount cleanup runs, so keep the time here.
  const current = useRef(lesson.position || 0);
  const [resumedAt, setResumedAt] = useState(null);
  const [failed, setFailed] = useState(false);

  const save = (force = false) => {
    const t = current.current;
    if (force ? Math.abs(t - lastSaved.current) >= 1 : t - lastSaved.current >= 10 || t < lastSaved.current - 10) {
      lastSaved.current = t;
      onPosition(Math.floor(t));
    }
  };
  // Save on the way out too (switching lesson, closing the tab).
  useEffect(() => {
    const out = () => save(true);
    window.addEventListener('pagehide', out);
    return () => {
      window.removeEventListener('pagehide', out);
      out();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (failed)
    return (
      <div className={s.videoFallback}>
        <p>The video didn’t load. Check your connection, or open it directly.</p>
        <Button href={lesson.videoUrl} target="_blank" rel="noreferrer" variant="secondary">
          Open the video
        </Button>
      </div>
    );

  return (
    <div className={s.video}>
      <video
        ref={ref}
        src={lesson.videoUrl}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          const p = lesson.position || 0;
          if (p > 5 && p < v.duration - 5) {
            v.currentTime = p;
            setResumedAt(p);
          } else current.current = 0;
        }}
        onTimeUpdate={(e) => {
          current.current = e.currentTarget.currentTime;
          save();
        }}
        onPause={() => save(true)}
        onEnded={() => {
          save(true);
          onEnded();
        }}
        onError={() => setFailed(true)}
      >
        <track kind="captions" />
      </video>
      {resumedAt !== null && (
        <p className={s.resumed}>
          Picked up at {mmss(resumedAt)}.{' '}
          <button
            type="button"
            className={s.textLink}
            onClick={() => {
              if (ref.current) ref.current.currentTime = 0;
              current.current = 0;
              setResumedAt(null);
            }}
          >
            <RotateCcw size={13} aria-hidden="true" className={s.inlineIcon} /> Start over
          </button>
        </p>
      )}
    </div>
  );
}

/** Lesson notes: blank lines make paragraphs, lines starting "- " make a list. */
export function LessonText({ text }) {
  if (!text) return null;
  const blocks = text.trim().split(/\n\s*\n/);
  return (
    <div className={s.prose}>
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        const items = lines.filter((l) => /^\s*[-•]\s+/.test(l));
        if (items.length && items.length >= lines.length - 1) {
          const lead = lines.find((l) => !/^\s*[-•]\s+/.test(l));
          return (
            <div key={i}>
              {lead && <p className={s.proseLead}>{lead}</p>}
              <ul>
                {items.map((l) => (
                  <li key={l}>{l.replace(/^\s*[-•]\s+/, '')}</li>
                ))}
              </ul>
            </div>
          );
        }
        return <p key={i}>{b}</p>;
      })}
    </div>
  );
}
