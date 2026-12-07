import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Award, CalendarPlus, Check, Circle, Clock, MapPin, Users } from 'lucide-react';
import { formatNaira } from '@/lib/format';
import { cohortIcs, dayMonth, longDate, timeOf, cohortDates } from '@/lib/academy';
import { downloadIcs } from '@/lib/ics';
import { Avatar, Badge, Button } from '@/components/ui';
import { ProgressRing } from './ProgressRing';
import s from './workspace.module.scss';

const relDue = (d) => {
  const days = Math.ceil((new Date(d) - Date.now()) / 86_400_000);
  if (days < 0) return { text: `${Math.abs(days)} day${days === -1 ? '' : 's'} late`, late: true };
  if (days === 0) return { text: 'Due today', soon: true };
  if (days === 1) return { text: 'Due tomorrow', soon: true };
  return { text: `Due ${dayMonth(d)}`, soon: days <= 3 };
};

export function OverviewTab({ course: c, onTab, onPay }) {
  const [, setParams] = useSearchParams();
  const { progress, attendance, nextSession, deadlines, certificate, billing, cohort, programme } = c;
  const minPct = programme.certificateRules?.minAttendancePct ?? 80;
  const openLesson = (lessonId) => setParams({ tab: 'lessons', ...(lessonId ? { lesson: lessonId } : {}) });

  return (
    <div className={s.overviewGrid}>
      {/* Progress */}
      <section className={s.card} aria-labelledby="ov-progress">
        <h2 id="ov-progress" className={s.cardTitle}>
          Your progress
        </h2>
        <div className={s.progressRow}>
          <ProgressRing value={progress.pct} label={`${progress.pct}%`} sub="complete" />
          <div className={s.progressText}>
            <p>
              <strong>
                {progress.completed} of {progress.total}
              </strong>{' '}
              lessons done
            </p>
            {c.status === 'active' && (
              <Button size="sm" iconRight={<ArrowRight size={15} />} onClick={() => openLesson(c.lastLesson)}>
                {c.lastLesson && progress.completed ? 'Continue where you left off' : 'Start learning'}
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Next class */}
      <section className={s.card} aria-labelledby="ov-next">
        <h2 id="ov-next" className={s.cardTitle}>
          Next class
        </h2>
        {nextSession ? (
          <>
            <p className={s.bigDate}>
              {nextSession.day}, {longDate(nextSession.start).replace(/ \d{4}$/, '')}
            </p>
            <ul className={s.metaList}>
              <li>
                <Clock size={15} aria-hidden="true" /> {timeOf(nextSession.start)}–{timeOf(nextSession.end)}
              </li>
              <li>
                <MapPin size={15} aria-hidden="true" /> {nextSession.location}
              </li>
              {cohort.tutors?.length > 0 && (
                <li>
                  <Users size={15} aria-hidden="true" /> With {cohort.tutors.map((t) => t.name).join(', ')}
                </li>
              )}
            </ul>
            <Button size="sm" variant="secondary" iconLeft={<CalendarPlus size={15} />} onClick={() => downloadIcs(cohortIcs(cohort, programme), `north-wear-${programme.slug}-classes.ics`)}>
              Add all classes to calendar
            </Button>
          </>
        ) : (
          <p className={s.muted}>{c.status === 'completed' ? 'The course has finished. Well done.' : `Classes run ${cohortDates(cohort)}.`}</p>
        )}
      </section>

      {/* Deadlines */}
      <section className={s.card} aria-labelledby="ov-due">
        <div className={s.cardHead}>
          <h2 id="ov-due" className={s.cardTitle}>
            Coming up
          </h2>
          <button type="button" className={s.textLink} onClick={() => onTab('assignments')}>
            All assignments
          </button>
        </div>
        {deadlines.length ? (
          <ul className={s.deadlines}>
            {deadlines.map((d) => {
              const due = relDue(d.dueDate);
              return (
                <li key={d.id}>
                  <button type="button" onClick={() => setParams({ tab: 'assignments', open: d.id })}>
                    <span className={s.deadlineTitle}>
                      {d.title}
                      {d.status === 'resubmit' && (
                        <Badge tone="gold" size="sm">
                          Resubmit
                        </Badge>
                      )}
                    </span>
                    <span className={due.late ? s.late : due.soon ? s.soon : s.muted}>{due.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={s.muted}>
            <Check size={15} aria-hidden="true" className={s.inlineIcon} /> Nothing waiting on you. Nice.
          </p>
        )}
      </section>

      {/* Attendance */}
      <section className={s.card} aria-labelledby="ov-att">
        <div className={s.cardHead}>
          <h2 id="ov-att" className={s.cardTitle}>
            Attendance
          </h2>
          <button type="button" className={s.textLink} onClick={() => onTab('attendance')}>
            My QR pass
          </button>
        </div>
        {attendance.held ? (
          <>
            <p className={s.bigNumber}>
              {attendance.pct}%<span> of {attendance.held} classes so far</span>
            </p>
            <div className={s.meter} aria-hidden="true">
              <span style={{ width: `${attendance.pct}%` }} data-ok={attendance.pct >= minPct || undefined} />
              <i style={{ left: `${minPct}%` }} />
            </div>
            <p className={s.muted}>
              {attendance.pct >= minPct ? `Above the ${minPct}% you need for your certificate.` : `You need ${minPct}% for your certificate. Every class counts.`}
            </p>
          </>
        ) : (
          <p className={s.muted}>Your first class hasn’t happened yet. Bring your QR pass on day one.</p>
        )}
      </section>

      {/* Certificate */}
      <section className={`${s.card} ${s.cardWide}`} aria-labelledby="ov-cert">
        <div className={s.cardHead}>
          <h2 id="ov-cert" className={s.cardTitle}>
            <Award size={18} aria-hidden="true" className={s.goldIcon} /> Certificate
          </h2>
          <button type="button" className={s.textLink} onClick={() => onTab('certificate')}>
            {certificate.issued ? 'View certificate' : 'What’s needed'}
          </button>
        </div>
        {certificate.issued ? (
          <p>
            Issued <strong>{longDate(certificate.issued.issuedAt)}</strong> · {certificate.issued.grade} · {certificate.issued.certNo}
          </p>
        ) : (
          <ul className={s.checkStrip}>
            {certificate.checks.map((k) => (
              <li key={k.key} data-ok={k.passed || undefined}>
                {k.passed ? <Check size={15} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />} {k.label}
                {k.key === 'fees' && !k.passed && (
                  <button type="button" className={s.textLink} onClick={onPay}>
                    Pay {formatNaira(billing.balanceDue)}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {cohort.tutors?.length > 0 && (
        <section className={`${s.card} ${s.cardWide} ${s.tutorStrip}`} aria-label="Your tutors">
          {cohort.tutors.map((t) => (
            <span key={t.id} className={s.tutorChip}>
              <Avatar name={t.name} src={t.avatarUrl} size={32} /> {t.name}
            </span>
          ))}
          <span className={s.muted}>Questions between classes? Ask in class or message the academy on WhatsApp.</span>
        </section>
      )}
    </div>
  );
}
