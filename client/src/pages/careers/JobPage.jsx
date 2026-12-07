import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, Banknote, Briefcase, CalendarClock, Camera, Check, FileText, MapPin } from 'lucide-react';
import { careersApi, qk } from '@/lib/endpoints';
import { closesText, jobPostingLd, statusLabel, TALENT_POOL, ago } from '@/lib/careers';
import { photos } from '@/config/photos';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import s from './careers.module.scss';

export default function JobPage() {
  const { jobSlug } = useParams();
  const { data: job, isLoading, isError, error, refetch } = useQuery({ queryKey: qk.job(jobSlug), queryFn: () => careersApi.job(jobSlug), staleTime: 60_000 });

  if (isLoading) return <JobSkeleton />;
  if (isError)
    return (
      <div className={s.page}>
        <div className={s.jobHead}>
          <EmptyState
            title={error?.status === 404 ? 'That role isn’t open any more' : 'We couldn’t load this role'}
            description={error?.status === 404 ? 'It may have been filled. Have a look at what’s open, or join the talent pool.' : 'Check your connection and try again.'}
            action={error?.status === 404 ? <Button to="/careers#roles">See open roles</Button> : <Button onClick={() => refetch()}>Try again</Button>}
          />
        </div>
      </div>
    );

  const applyTo = `/careers/apply/${job.slug}`;
  const closes = closesText(job.closesAt);
  const apprentice = job.type === 'apprenticeship';

  return (
    <div className={s.page}>
      <Seo title={`${job.title} · Careers`} description={job.summary} image={photos.careers} jsonLd={job.open ? jobPostingLd(job) : null} />

      <nav className={s.crumbs} aria-label="Breadcrumb">
        <PrefetchLink to="/careers">Careers</PrefetchLink> / <span aria-current="page">{job.department}</span>
      </nav>

      <header className={s.jobHead}>
        <p className={s.eyebrow}>
          {job.department}
          {job.isNew ? ' · New' : ''}
        </p>
        <h1 className={s.jobTitle}>{job.title}</h1>
        <dl className={s.jobFacts}>
          <div>
            <dt>
              <Briefcase size={15} aria-label="Type" />
            </dt>
            <dd>{job.typeLabel}</dd>
          </div>
          <div>
            <dt>
              <MapPin size={15} aria-label="Location" />
            </dt>
            <dd>{job.location}</dd>
          </div>
          {job.salaryRange && (
            <div>
              <dt>
                <Banknote size={15} aria-label="Pay" />
              </dt>
              <dd>{job.salaryRange}</dd>
            </div>
          )}
          {closes && (
            <div>
              <dt>
                <CalendarClock size={15} aria-label="Deadline" />
              </dt>
              <dd suppressHydrationWarning>{closes}</dd>
            </div>
          )}
        </dl>
      </header>

      <div className={s.jobLayout}>
        <article className={s.jobMain}>
          <p className={s.jobSummary}>{job.summary}</p>
          {job.description && (
            <section className={s.block} aria-labelledby="about-role">
              <h2 id="about-role" className={s.blockTitle}>
                About the role
              </h2>
              <p className={s.prose}>{job.description}</p>
            </section>
          )}
          {job.responsibilities.length > 0 && (
            <section className={s.block} aria-labelledby="day-to-day">
              <h2 id="day-to-day" className={s.blockTitle}>
                Day to day
              </h2>
              <Ticks items={job.responsibilities} />
            </section>
          )}
          {job.requirements.length > 0 && (
            <section className={s.block} aria-labelledby="looking-for">
              <h2 id="looking-for" className={s.blockTitle}>
                What we’re looking for
              </h2>
              <Ticks items={job.requirements} />
            </section>
          )}
          {job.skills.length > 0 && (
            <section className={s.block} aria-labelledby="skills">
              <h2 id="skills" className={s.blockTitle}>
                Skills
              </h2>
              <ul className={s.chips}>
                {job.skills.map((k) => (
                  <li key={k}>{k}</li>
                ))}
              </ul>
            </section>
          )}
          <section className={s.block} aria-labelledby="how">
            <h2 id="how" className={s.blockTitle}>
              How hiring works
            </h2>
            <ol className={s.howList}>
              <li>You apply with a few photos of your work. It takes about ten minutes.</li>
              <li>A master tailor looks at every portfolio, usually within a week.</li>
              <li>If it’s a fit, we invite you for a short practical test at the bench, then a conversation.</li>
              <li>We make an offer, and you can follow each step from your account.</li>
            </ol>
          </section>
        </article>

        <aside className={s.applyCard} aria-label="Apply">
          {job.mine ? (
            <>
              <h2 className={s.applyTitle}>You’ve applied</h2>
              <div className={s.mine}>
                <span>
                  Status: <strong>{statusLabel(job.mine.status)}</strong>
                </span>
              </div>
              <Button to="/account/applications" variant="secondary" fullWidth>
                Track your application
              </Button>
            </>
          ) : job.open ? (
            <>
              <h2 className={s.applyTitle}>Apply for this role</h2>
              <ul className={s.applyNeeds}>
                <li>
                  <Camera size={15} aria-hidden="true" /> 3 to 10 photos of things you’ve made
                </li>
                <li>
                  <FileText size={15} aria-hidden="true" /> A CV if you have one (optional)
                </li>
                <li>
                  <BadgeCheck size={15} aria-hidden="true" /> Your Academy certificate number, if you studied with us
                </li>
              </ul>
              <Button to={applyTo} size="lg" fullWidth iconRight={<ArrowRight size={16} />}>
                Start application
              </Button>
              <p>Your answers save as you go, so you can finish later on any device.</p>
              {apprentice && (
                <Badge tone="gold" icon={<BadgeCheck size={14} />}>
                  Academy graduates fast-tracked
                </Badge>
              )}
            </>
          ) : (
            <>
              <h2 className={s.applyTitle}>This role has closed</h2>
              <p>Join the talent pool and we’ll be in touch when something similar opens.</p>
              <Button to={`/careers/apply/${TALENT_POOL}`} variant="secondary" fullWidth>
                Join the talent pool
              </Button>
            </>
          )}
          <p className={s.muted} suppressHydrationWarning>
            Posted {ago(job.postedAt)}
          </p>
        </aside>
      </div>

      {job.similar.length > 0 && (
        <section className={s.similar} aria-labelledby="similar-title">
          <div className={s.sectionHead}>
            <h2 id="similar-title" className={s.sectionTitle}>
              Other roles
            </h2>
          </div>
          <ul className={s.roles}>
            {job.similar.map((j) => (
              <li key={j.id} className={s.role}>
                <div className={s.roleMain}>
                  <p className={s.roleMeta}>
                    {j.department} · {j.typeLabel}
                  </p>
                  <h3 className={s.roleTitle}>
                    <PrefetchLink to={`/careers/${j.slug}`}>{j.title}</PrefetchLink>
                  </h3>
                  <p className={s.roleSummary}>{j.summary}</p>
                </div>
                <dl className={s.roleFacts}>
                  <div>
                    <dt className="visually-hidden">Location</dt>
                    <dd>
                      <MapPin size={14} aria-hidden="true" /> {j.location}
                    </dd>
                  </div>
                </dl>
                <ArrowRight size={20} aria-hidden="true" className={s.roleArrow} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {job.open && !job.mine && (
        <div className={s.stickyBar}>
          <p>{job.title}</p>
          <Button to={applyTo} iconRight={<ArrowRight size={16} />}>
            Apply
          </Button>
        </div>
      )}
    </div>
  );
}

function Ticks({ items }) {
  return (
    <ul className={s.ticks}>
      {items.map((t) => (
        <li key={t}>
          <Check size={16} aria-hidden="true" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function JobSkeleton() {
  return (
    <div className={s.page} aria-busy="true">
      <div className={s.jobHead}>
        <Skeleton width={120} height={12} />
        <Skeleton width="60%" height={48} />
        <Skeleton width={300} height={16} />
      </div>
      <div className={s.jobLayout}>
        <div style={{ display: 'grid', gap: 16 }}>
          <Skeleton height={60} />
          <Skeleton height={160} />
          <Skeleton height={160} />
        </div>
        <Skeleton height={280} radius={12} />
      </div>
    </div>
  );
}
