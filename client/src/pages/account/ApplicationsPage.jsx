import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, Briefcase, CalendarPlus, Check, Clock, MapPin, User } from 'lucide-react';
import { careersApi, qk } from '@/lib/endpoints';
import { ago, shortDate, statusLine } from '@/lib/careers';
import { appointmentIcs, downloadIcs } from '@/lib/ics';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import shop from './shop.module.scss';
import s from './applications.module.scss';

const whenText = (d) =>
  new Intl.DateTimeFormat('en-NG', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' }).format(new Date(d));

export default function ApplicationsPage() {
  // Stages move when the team acts, so check again now and then while the page is open.
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.myApplications, queryFn: careersApi.mine, refetchInterval: 60_000 });

  return (
    <div>
      <Seo title="Applications" noindex />
      <header className={shop.head}>
        <div>
          <p className={shop.eyebrow}>Careers</p>
          <h1 className={shop.title}>Applications</h1>
          <p className={shop.intro}>Where each application stands. We email you whenever it moves.</p>
        </div>
      </header>

      {isLoading && (
        <div className={s.list}>
          <Skeleton height={220} radius={12} />
        </div>
      )}
      {isError && <EmptyState title="We couldn’t load your applications" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.length && (
        <EmptyState
          icon={<Briefcase size={28} />}
          title="No applications yet"
          description="When you apply for a role at North Wear, you can follow every step here."
          action={<Button to="/careers">See open roles</Button>}
        />
      )}
      {data?.length > 0 && (
        <ul className={s.list}>
          {data.map((a) => (
            <ApplicationCard key={a.id} a={a} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ApplicationCard({ a }) {
  const { tracker } = a;
  const tone = a.status === 'hired' ? 'success' : a.status === 'rejected' ? 'outline' : a.status === 'offer' ? 'gold' : 'accent';
  return (
    <li className={s.card}>
      <div className={s.top}>
        <div className={s.titleWrap}>
          <h2 className={s.title}>{a.job ? <PrefetchLink to={`/careers/${a.job.slug}`}>{a.job.title}</PrefetchLink> : 'Talent pool'}</h2>
          <p className={s.meta}>
            {a.job ? `${a.job.department} · ${a.job.typeLabel} · ` : ''}Applied {ago(a.submittedAt)}
          </p>
        </div>
        <div className={s.badges}>
          {a.verifiedGraduate && (
            <Badge tone="success" size="sm" icon={<BadgeCheck size={12} />}>
              Verified Graduate
            </Badge>
          )}
          <Badge tone={tone}>{a.statusLabel}</Badge>
        </div>
      </div>

      {tracker.rejected ? null : (
        <ol className={s.tracker} aria-label="Progress">
          {tracker.steps.map((st, i) => {
            const state = i < tracker.step ? 'done' : i === tracker.step ? 'current' : 'todo';
            const at = tracker.reached?.[st.id];
            return (
              <li key={st.id} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                <span className={s.dot} aria-hidden="true">
                  {state === 'done' && <Check size={12} strokeWidth={3} />}
                </span>
                <span className={s.stepLabel}>{st.label}</span>
                {at && state !== 'todo' && <span className={s.stepDate}>{shortDate(at)}</span>}
                <span className="visually-hidden">{state === 'done' ? ' (done)' : state === 'current' ? ' (current stage)' : ''}</span>
              </li>
            );
          })}
        </ol>
      )}

      <p className={s.line} data-rejected={tracker.rejected || undefined}>
        {statusLine(a)}
      </p>

      {a.upcoming.length > 0 && (
        <ul className={s.appts}>
          {a.upcoming.map((x) => (
            <li key={x.id} className={s.appt}>
              <div>
                <p className={s.apptTitle}>{x.typeLabel}</p>
                <p className={s.apptMeta}>
                  <Clock size={13} aria-hidden="true" /> {whenText(x.start)}
                </p>
                {x.location && (
                  <p className={s.apptMeta}>
                    <MapPin size={13} aria-hidden="true" /> {x.location}
                  </p>
                )}
                {x.staff?.name && (
                  <p className={s.apptMeta}>
                    <User size={13} aria-hidden="true" /> With {x.staff.name}
                  </p>
                )}
                {x.notes && <p className={s.apptMeta}>{x.notes}</p>}
              </div>
              <Button size="sm" variant="secondary" iconLeft={<CalendarPlus size={14} />} onClick={() => downloadIcs(appointmentIcs(x), `north-wear-${x.type}.ics`)}>
                Add to calendar
              </Button>
            </li>
          ))}
        </ul>
      )}

      <p className={s.foot}>
        {a.portfolioCount} {a.portfolioCount === 1 ? 'photo' : 'photos'}
        {a.hasCv ? ' and your CV' : ''} on file
        {a.status === 'rejected' && (
          <>
            {' · '}
            <PrefetchLink to="/careers">See other roles</PrefetchLink>
          </>
        )}
      </p>
    </li>
  );
}
