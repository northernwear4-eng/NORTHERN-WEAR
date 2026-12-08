/**
 * The account overview for someone who came to North Wear to work here, not to shop: where each
 * application stands, the next interview or test, the details we'll contact them on, and other
 * roles open now. The shop sections join in once they order, book a fitting or save measurements.
 */
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Briefcase, CalendarClock, GraduationCap, Mail, Phone } from 'lucide-react';
import { careersApi, qk } from '@/lib/endpoints';
import { closesText } from '@/lib/careers';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { ApplicationCard } from './ApplicationCard';
import s from './CareersOverview.module.scss';

const nextText = (d) =>
  new Intl.DateTimeFormat('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Africa/Lagos',
  }).format(new Date(d));

/** Still in the running first, newest first within each. */
const order = (apps) =>
  [...apps].sort(
    (a, b) =>
      Number(a.status === 'rejected') - Number(b.status === 'rejected') ||
      new Date(b.submittedAt) - new Date(a.submittedAt)
  );

export function CareersOverview({ user }) {
  const apps = useQuery({
    queryKey: qk.myApplications,
    queryFn: careersApi.mine,
    refetchInterval: 60_000,
  });
  const jobs = useQuery({
    queryKey: qk.jobs({}),
    queryFn: () => careersApi.jobs({}),
    staleTime: 10 * 60_000,
  });

  const list = order(apps.data || []);
  const live = list.filter((a) => !['rejected', 'hired'].includes(a.status));
  const next = list
    .flatMap((a) => a.upcoming.map((x) => ({ ...x, job: a.job?.title || 'the talent pool' })))
    .sort((a, b) => new Date(a.start) - new Date(b.start))[0];
  const appliedTo = new Set(list.map((a) => a.job?.slug).filter(Boolean));
  const others = (jobs.data?.jobs || [])
    .filter((j) => j.open && !appliedTo.has(j.slug))
    .slice(0, 3);

  return (
    <>
      <section className={s.summary} aria-label="Where you stand">
        <div>
          <p className={s.kicker}>
            {apps.isLoading
              ? 'Checking your applications…'
              : live.length
                ? `${live.length} ${live.length === 1 ? 'application' : 'applications'} in progress`
                : list.length
                  ? 'No applications in progress'
                  : 'No applications yet'}
          </p>
          {next ? (
            <p className={s.next}>
              <CalendarClock size={18} aria-hidden="true" />
              <span>
                <strong>
                  {next.typeLabel}, {nextText(next.start)}
                </strong>
                {next.location ? ` at ${next.location}` : ''} for {next.job}.
              </span>
            </p>
          ) : (
            <p className={s.lead}>
              We read every application ourselves and email you the moment one moves.
            </p>
          )}
        </div>
        <Button to="/careers" variant="light" iconRight={<ArrowRight size={16} />}>
          See open roles
        </Button>
      </section>

      <section aria-labelledby="my-applications">
        <div className={s.head}>
          <h2 id="my-applications" className={s.title}>
            Your applications
          </h2>
          {list.length > 1 && (
            <PrefetchLink to="/account/applications" className={s.more}>
              All applications <ArrowRight size={14} aria-hidden="true" />
            </PrefetchLink>
          )}
        </div>
        {apps.isLoading ? (
          <Skeleton height={220} radius={12} />
        ) : apps.isError ? (
          <EmptyState
            title="We couldn’t load your applications"
            action={<Button onClick={() => apps.refetch()}>Try again</Button>}
          />
        ) : list.length === 0 ? (
          <EmptyState
            icon={<Briefcase size={28} />}
            title="No applications yet"
            description="When you apply for a role at North Wear, you can follow every step here."
            action={<Button to="/careers">See open roles</Button>}
          />
        ) : (
          <ul className={s.apps}>
            {list.slice(0, 2).map((a) => (
              <ApplicationCard key={a.id} a={a} />
            ))}
          </ul>
        )}
      </section>

      <div className={s.pair}>
        <section className={s.panel} aria-labelledby="contact-title">
          <h2 id="contact-title" className={s.panelTitle}>
            How we’ll reach you
          </h2>
          <p className={s.muted}>
            Interview times and offers come by email, and we may call. Keep these up to date.
          </p>
          <ul className={s.contact}>
            <li>
              <Mail size={15} aria-hidden="true" /> {user.email}
            </li>
            <li>
              <Phone size={15} aria-hidden="true" />{' '}
              {user.phone || <span className={s.missing}>No phone number yet</span>}
            </li>
          </ul>
          <PrefetchLink to="/account/settings" className={s.more}>
            {user.phone ? 'Update your details' : 'Add a phone number'}{' '}
            <ArrowRight size={14} aria-hidden="true" />
          </PrefetchLink>
        </section>

        <section className={s.panel} aria-labelledby="roles-title">
          <h2 id="roles-title" className={s.panelTitle}>
            Also hiring
          </h2>
          {jobs.isLoading ? (
            <Skeleton lines={3} />
          ) : others.length ? (
            <ul className={s.roles}>
              {others.map((j) => (
                <li key={j.id}>
                  <PrefetchLink to={`/careers/${j.slug}`} className={s.role}>
                    <span className={s.roleTitle}>{j.title}</span>
                    <span className={s.roleMeta}>
                      {[j.department, j.typeLabel, closesText(j.closesAt)].filter(Boolean).join(' · ')}
                    </span>
                  </PrefetchLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.muted}>
              Nothing else open right now. New roles are posted on the careers page first.
            </p>
          )}
        </section>
      </div>

      <section className={s.learn} aria-labelledby="learn-title">
        <GraduationCap size={22} aria-hidden="true" />
        <div>
          <h2 id="learn-title" className={s.panelTitle}>
            Still building your skills?
          </h2>
          <p className={s.muted}>
            Our Workshop Apprenticeship teaches the trade at the bench in Kano, from the first cut
            to a finished babban riga.
          </p>
        </div>
        <Button to="/careers/apprenticeship" variant="link" iconRight={<ArrowRight />}>
          About the apprenticeship
        </Button>
      </section>

      <p className={s.foot}>
        Shopping with us too? Your orders, fittings and measurements will appear here as soon as
        you do. <PrefetchLink to="/collections">Browse styles</PrefetchLink> or{' '}
        <PrefetchLink to="/market">visit the Market</PrefetchLink>.
      </p>
    </>
  );
}
