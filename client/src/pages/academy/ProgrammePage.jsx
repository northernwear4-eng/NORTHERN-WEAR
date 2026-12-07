import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, BellRing, CalendarDays, Check, ChevronDown, Clock, GraduationCap, MapPin, Package, Plus } from 'lucide-react';
import { academyApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { cohortDates, formatSchedule, seatsText, startsIn, longDate } from '@/lib/academy';
import { useRequireAuth } from '@/hooks/useAuth';
import { Avatar, Badge, Button, EmptyState, Img, Skeleton } from '@/components/ui';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Seo } from '@/components/layout/Seo';
import { courseLd, breadcrumbLd } from '@/lib/seo';
import s from './academy.module.scss';

export default function ProgrammePage() {
  const { programmeSlug } = useParams();
  // Seats move as people enrol: refresh quietly while the page is open.
  const { data: p, isLoading, isError, error } = useQuery({
    queryKey: qk.programme(programmeSlug),
    queryFn: () => academyApi.programme(programmeSlug),
    refetchInterval: 30_000,
  });

  if (isLoading) return <ProgrammeSkeleton />;
  if (isError)
    return (
      <div className={s.section}>
        <EmptyState
          icon={<GraduationCap size={28} />}
          title={error?.status === 404 ? 'We couldn’t find that programme' : 'Something went wrong'}
          description={error?.status === 404 ? 'It may have been renamed. Here are the programmes running now.' : 'Check your connection and try again.'}
          action={<Button to="/academy">See all programmes</Button>}
        />
      </div>
    );

  const open = p.cohorts.filter((c) => c.status === 'open' && c.seatsLeft > 0);
  const next = open[0] || p.cohorts[0] || null;
  const parts = p.instalmentPlan.allowed && p.instalmentPlan.parts > 1 ? p.instalmentPlan.parts : 0;
  const mine = p.mine?.[0];
  const enrolTo = next ? `/academy/enrol/${next.id}` : null;
  const duration = p.durationWeeks >= 20 ? `${Math.round(p.durationWeeks / 4.3)} months` : `${p.durationWeeks} weeks`;

  return (
    <div className={s.pPage}>
      <Seo
        title={p.title}
        description={p.summary}
        image={p.coverImage?.url}
        jsonLd={[courseLd({ ...p, slug: programmeSlug }), breadcrumbLd([['Academy', '/academy'], [p.title]])]}
      />
      <nav className={s.crumbs} aria-label="Breadcrumb">
        <PrefetchLink to="/academy">Academy</PrefetchLink> <span aria-hidden="true">/</span> <span aria-current="page">{p.title}</span>
      </nav>

      <section className={s.pHero}>
        <div>
          <p className={s.eyebrow}>
            {p.levelLabel} · {p.modeLabel}
          </p>
          <h1 className={s.pTitle}>{p.title}</h1>
          <p className={s.lead}>{p.summary}</p>
          <dl className={s.pFacts}>
            <div>
              <dt>Duration</dt>
              <dd>{duration}</dd>
            </div>
            <div>
              <dt>Format</dt>
              <dd>{p.modeLabel}</dd>
            </div>
            <div>
              <dt>Next start</dt>
              <dd>{next ? longDate(next.startDate) : 'To be announced'}</dd>
            </div>
            <div>
              <dt>Fee</dt>
              <dd>{formatNaira(p.fee)}</dd>
            </div>
          </dl>
          {mine ? (
            <p className={s.mineBanner}>
              <GraduationCap size={18} aria-hidden="true" /> {mine.status === 'completed' ? 'You’ve completed this programme.' : 'You’re enrolled on this programme.'}
              <Button to={`/learn/${mine.enrollment}`} size="sm">
                Open my workspace
              </Button>
            </p>
          ) : (
            <div className={s.heroActions}>
              {enrolTo && next.status === 'open' && next.seatsLeft > 0 ? (
                <Button to={enrolTo} size="lg">
                  Enrol for {next.name}
                </Button>
              ) : (
                <Button href="#dates" size="lg">
                  See dates
                </Button>
              )}
              <Button href="#curriculum" variant="ghost" size="lg">
                Week by week
              </Button>
            </div>
          )}
        </div>
        <div className={s.pArt}>
          <Img src={p.coverImage?.url} alt={p.coverImage?.alt || ''} ratio={5 / 4} sizes="(min-width: 1024px) 45vw, 100vw" priority />
        </div>
      </section>

      <div className={s.layout}>
        <div className={s.main}>
          <section className={s.block} aria-labelledby="outcomes">
            <h2 id="outcomes" className={s.blockTitle}>
              What you’ll be able to do
            </h2>
            {p.description && <p className={s.description}>{p.description}</p>}
            <ul className={s.ticks}>
              {p.outcomes.map((o) => (
                <li key={o}>
                  <Check size={18} aria-hidden="true" /> {o}
                </li>
              ))}
            </ul>
          </section>

          <section id="curriculum" className={s.block} aria-labelledby="curriculum-title">
            <h2 id="curriculum-title" className={s.blockTitle}>
              Week by week
            </h2>
            <Curriculum weeks={p.curriculum} />
          </section>

          <section id="dates" className={s.block} aria-labelledby="dates-title">
            <h2 id="dates-title" className={s.blockTitle}>
              Dates
            </h2>
            {p.cohorts.length ? (
              <ul className={s.cohorts}>
                {p.cohorts.map((c) => (
                  <CohortRow key={c.id} c={c} slug={p.slug} mine={p.mine?.some((m) => m.cohort === c.id)} />
                ))}
              </ul>
            ) : (
              <EmptyState compact icon={<CalendarDays size={24} />} title="New dates are coming" description="Message us on WhatsApp and we’ll tell you the moment the next cohort opens." />
            )}
          </section>

          {p.tutors.length > 0 && (
            <section className={s.block} aria-labelledby="tutors-title">
              <h2 id="tutors-title" className={s.blockTitle}>
                Your tutors
              </h2>
              <div className={s.tutors}>
                {p.tutors.map((t) => (
                  <div key={t.id} className={s.tutor}>
                    <Avatar src={t.photoUrl} name={t.name} size={64} />
                    <div>
                      <p className={s.tutorName}>{t.name}</p>
                      <p className={s.tutorRole}>{t.title}</p>
                      {t.bio && <p className={s.description}>{t.bio}</p>}
                      <p className={s.tutorSkills}>
                        {t.skills.map((k) => (
                          <Badge key={k} tone="outline" size="sm">
                            {k}
                          </Badge>
                        ))}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {p.kitIncluded.length > 0 && (
            <section className={s.block} aria-labelledby="kit-title">
              <h2 id="kit-title" className={s.blockTitle}>
                Kit included
              </h2>
              <ul className={s.ticks}>
                {p.kitIncluded.map((k) => (
                  <li key={k}>
                    <Package size={18} aria-hidden="true" /> {k}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={s.block} aria-labelledby="cert-title">
            <h2 id="cert-title" className={s.blockTitle}>
              Earning your certificate
            </h2>
            <div className={s.rules}>
              <ul>
                <li>
                  <Award size={18} aria-hidden="true" /> Attend at least {p.certificateRules.minAttendancePct}% of sessions. Your tutor scans your personal QR code at each class.
                </li>
                {p.certificateRules.mustPassAllPracticals && p.stats.practicals > 0 && (
                  <li>
                    <Award size={18} aria-hidden="true" /> Pass all {p.stats.practicals} practicals at {p.certificateRules.passMarkPct}% or more. You can resubmit if your tutor asks.
                  </li>
                )}
                {p.certificateRules.finalProject && p.stats.finalProject && (
                  <li>
                    <Award size={18} aria-hidden="true" /> Complete and present a final project.
                  </li>
                )}
                <li>
                  <Award size={18} aria-hidden="true" /> Settle your fees.
                </li>
              </ul>
              <p>When everything is in place, your certificate is issued automatically, with a number and QR code anyone can verify online.</p>
            </div>
          </section>

          {p.stories.length > 0 && (
            <section className={s.block} aria-labelledby="stories-title">
              <h2 id="stories-title" className={s.blockTitle}>
                From our graduates
              </h2>
              <div className={s.stories}>
                {p.stories.map((t) => (
                  <figure key={t.id} className={s.story}>
                    <blockquote>“{t.quote}”</blockquote>
                    <figcaption>
                      <strong>{t.name}</strong> · {t.context}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          {p.faqs.length > 0 && (
            <section className={s.block} aria-labelledby="faq-title">
              <h2 id="faq-title" className={s.blockTitle}>
                Questions
              </h2>
              <div className={s.faqs}>
                {p.faqs.map((f) => (
                  <details key={f.q}>
                    <summary>
                      {f.q} <Plus size={18} aria-hidden="true" />
                    </summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className={s.aside} aria-label="Enrolment">
          <div>
            <p className={s.asideFee}>{formatNaira(p.fee)}</p>
            <p className={s.asideNote}>{parts ? `or ${parts} instalments, the first ${formatNaira(Math.round(p.fee / parts / 500) * 500)} to secure your seat` : 'Paid in full at enrolment'}</p>
          </div>
          {next && (
            <dl className={s.asideList}>
              <div>
                <dt>Next cohort</dt>
                <dd>{next.name}</dd>
              </div>
              <div>
                <dt>Dates</dt>
                <dd>{cohortDates(next)}</dd>
              </div>
              <div>
                <dt>Classes</dt>
                <dd>{formatSchedule(next.schedule)}</dd>
              </div>
              <div>
                <dt>Seats</dt>
                <dd aria-live="polite">{seatsText(next)}</dd>
              </div>
            </dl>
          )}
          {mine ? (
            <Button to={`/learn/${mine.enrollment}`} fullWidth>
              Open my workspace
            </Button>
          ) : next && next.status === 'open' && next.seatsLeft > 0 ? (
            <Button to={enrolTo} fullWidth size="lg">
              Enrol now
            </Button>
          ) : (
            <Button href="#dates" fullWidth variant="secondary">
              Join the waitlist
            </Button>
          )}
          <p className={s.asideNote}>Questions? Message us on WhatsApp: a tutor replies, not a bot.</p>
        </aside>
      </div>

      {!mine && (
        <div className={s.sticky} data-sticky-cta>
          <div>
            <p className={s.stickyPrice}>{formatNaira(p.fee)}</p>
            <p className={s.stickyNote}>{next ? seatsText(next) : 'Dates coming soon'}</p>
          </div>
          {next && next.status === 'open' && next.seatsLeft > 0 ? <Button to={enrolTo}>Enrol</Button> : <Button href="#dates" variant="secondary">See dates</Button>}
        </div>
      )}
    </div>
  );
}

function Curriculum({ weeks }) {
  const [open, setOpen] = useState(() => new Set([weeks[0]?.week]));
  const toggle = (w) =>
    setOpen((prev) => {
      const next = new Set(prev);
      next.has(w) ? next.delete(w) : next.add(w);
      return next;
    });
  return (
    <ol className={s.weeks}>
      {weeks.map((w, i) => {
        const id = `week-${w.week}`;
        const span = weeks[i + 1] && weeks[i + 1].week - w.week > 1 ? `Weeks ${w.week}–${weeks[i + 1].week - 1}` : `Week ${w.week}`;
        const expanded = open.has(w.week);
        return (
          <li key={w.week} className={s.week}>
            <button type="button" className={s.weekBtn} aria-expanded={expanded} aria-controls={id} onClick={() => toggle(w.week)}>
              <span className={s.weekNo}>{span}</span>
              <span className={s.weekName}>{w.title}</span>
              <ChevronDown size={18} aria-hidden="true" />
            </button>
            <ul id={id} className={s.topics} hidden={!expanded}>
              {w.topics.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

function CohortRow({ c, slug, mine }) {
  const queryClient = useQueryClient();
  const requireAuth = useRequireAuth();
  const waitlist = useMutation({
    mutationFn: () => (c.onWaitlist ? academyApi.leaveWaitlist(c.id) : academyApi.joinWaitlist(c.id)),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: qk.programme(slug) });
      if (data.onWaitlist) toast.success('You’re on the waitlist', { description: `We’ll email you the moment a seat opens in ${c.name}.` });
      else toast('You’ve left the waitlist');
    },
    onError: (err) => {
      toast.error(err.message);
      queryClient.invalidateQueries({ queryKey: qk.programme(slug) });
    },
  });
  const full = c.status === 'full' || c.seatsLeft <= 0;
  const takenPct = Math.min(100, Math.round(((c.capacity - c.seatsLeft) / c.capacity) * 100));

  return (
    <li className={s.cohort}>
      <div>
        <p className={s.cohortName}>
          {c.name} {full && <Badge tone="gold" size="sm">Full</Badge>}
        </p>
        <p className={s.cohortMeta}>
          <span>
            <CalendarDays size={15} aria-hidden="true" /> {cohortDates(c)}
          </span>
          <span>
            <Clock size={15} aria-hidden="true" /> {formatSchedule(c.schedule)}
          </span>
          <span>
            <MapPin size={15} aria-hidden="true" /> {c.location}
          </span>
        </p>
        <div className={s.seats}>
          <span aria-live="polite" suppressHydrationWarning>
            {seatsText(c)} · {startsIn(c.startDate)}
          </span>
          <span className={s.seatBar} data-low={c.seatsLeft <= 3 || undefined} aria-hidden="true">
            <span style={{ width: `${takenPct}%` }} />
          </span>
        </div>
      </div>
      <div className={s.cohortActions}>
        {mine ? (
          <Badge tone="success">You’re enrolled</Badge>
        ) : full ? (
          <>
            {c.onWaitlist && <p className={s.waitNote}>You’re on the waitlist</p>}
            <Button
              variant={c.onWaitlist ? 'ghost' : 'secondary'}
              iconLeft={c.onWaitlist ? null : <BellRing size={16} />}
              loading={waitlist.isPending}
              onClick={() => requireAuth(() => waitlist.mutate(), { reason: 'Sign in so we can tell you when a seat opens.' })}
            >
              {c.onWaitlist ? 'Leave waitlist' : 'Join waitlist'}
            </Button>
          </>
        ) : (
          <Button to={`/academy/enrol/${c.id}`}>Enrol</Button>
        )}
      </div>
    </li>
  );
}

function ProgrammeSkeleton() {
  return (
    <div className={s.pPage} aria-busy="true">
      <section className={s.pHero}>
        <div style={{ display: 'grid', gap: 16 }}>
          <Skeleton width={180} height={12} />
          <Skeleton width="80%" height={56} />
          <Skeleton height={60} />
          <Skeleton height={64} />
        </div>
        <Skeleton height={380} radius={12} />
      </section>
    </div>
  );
}
