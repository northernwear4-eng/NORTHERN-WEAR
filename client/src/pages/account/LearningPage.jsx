import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Award, CalendarClock, GraduationCap } from 'lucide-react';
import { learnApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { cohortDates, longDate, timeOf } from '@/lib/academy';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Img, Skeleton } from '@/components/ui';
import shop from './shop.module.scss';
import s from './learning.module.scss';

const TONE = { active: 'success', completed: 'gold', withdrawn: 'outline' };

export default function LearningPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.courses, queryFn: learnApi.courses });

  return (
    <div>
      <Seo title="Learning" noindex />
      <header className={shop.head}>
        <div>
          <p className={shop.eyebrow}>Academy</p>
          <h1 className={shop.title}>My courses</h1>
          <p className={shop.intro}>Your lessons, practicals, attendance pass and certificates, all in one workspace per course.</p>
        </div>
        <Button to="/academy" variant="secondary">
          Browse programmes
        </Button>
      </header>

      {isLoading && (
        <div className={s.list}>
          <Skeleton height={180} radius={12} />
          <Skeleton height={180} radius={12} />
        </div>
      )}
      {isError && <EmptyState title="We couldn’t load your courses" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.length && (
        <EmptyState
          icon={<GraduationCap size={28} />}
          title="You haven’t joined a course yet"
          description="Our programmes run from eight weeks to six months, taught in the workshop by working tailors. Instalments available."
          action={<Button to="/academy">See programmes</Button>}
        />
      )}
      {data?.length > 0 && (
        <ul className={s.list}>
          {data.map((c) => (
            <li key={c.id} className={s.course}>
              <PrefetchLink to={`/learn/${c.id}`} className={s.art} tabIndex={-1} aria-hidden="true">
                <Img src={c.programme.coverImage?.url} alt="" ratio={4 / 3} sizes="240px" />
              </PrefetchLink>
              <div className={s.body}>
                <div className={s.top}>
                  <Badge tone={TONE[c.status] || 'neutral'} size="sm">
                    {c.statusLabel}
                  </Badge>
                  {c.billing.overdue && (
                    <Badge tone="gold" size="sm">
                      Instalment due
                    </Badge>
                  )}
                </div>
                <h2 className={s.name}>
                  <PrefetchLink to={`/learn/${c.id}`}>{c.programme.title}</PrefetchLink>
                </h2>
                <p className={s.meta}>
                  {c.cohort.name} · {cohortDates(c.cohort)}
                </p>
                <div className={s.stats}>
                  <span className={s.bar} role="img" aria-label={`${c.progress.pct}% of lessons done`}>
                    <span style={{ width: `${c.progress.pct}%` }} />
                  </span>
                  <span>
                    {c.progress.completed}/{c.progress.total} lessons · {c.attendancePct}% attendance
                  </span>
                </div>
                {c.nextSession && (
                  <p className={s.meta}>
                    <CalendarClock size={14} aria-hidden="true" /> Next class {longDate(c.nextSession.start)}, {timeOf(c.nextSession.start)}
                  </p>
                )}
                {c.certificate && (
                  <p className={s.meta}>
                    <Award size={14} aria-hidden="true" /> Certificate {c.certificate.certNo} · {c.certificate.grade}
                  </p>
                )}
                {c.billing.balanceDue > 0 && <p className={s.meta}>Balance {formatNaira(c.billing.balanceDue)}</p>}
              </div>
              <Button to={`/learn/${c.id}`} iconRight={<ArrowRight size={16} />} className={s.open} variant={c.status === 'active' ? 'primary' : 'secondary'}>
                {c.status === 'active' ? 'Continue' : 'Open'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
