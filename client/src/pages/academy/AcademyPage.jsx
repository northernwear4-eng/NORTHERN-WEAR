import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, CalendarDays, Hammer, ScrollText, Search, Users } from 'lucide-react';
import { academyApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { cohortDates, seatsText, startsIn } from '@/lib/academy';
import { photos } from '@/config/photos';
import { Button, Img, Skeleton, EmptyState } from '@/components/ui';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Seo } from '@/components/layout/Seo';
import s from './academy.module.scss';

const STEPS = [
  { icon: CalendarDays, title: 'Pick a cohort', text: 'Small groups of 10 to 16, weekday or weekend. Your seat is held the moment you pay.' },
  { icon: ScrollText, title: 'Pay in full or in parts', text: 'Most programmes split into two or three instalments, spread across the course.' },
  { icon: Hammer, title: 'Learn by making', text: 'Sessions in the workshop on industrial machines, plus videos, readings and patterns in your online workspace.' },
  { icon: BadgeCheck, title: 'Earn a certificate', text: 'Meet the attendance and practical standards and it’s issued automatically, with a number anyone can check.' },
];

export default function AcademyPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.programmes, queryFn: academyApi.programmes, refetchInterval: 60_000 });

  return (
    <div className={s.page}>
      <Seo
        title="The Academy"
        description="Tailoring courses in Kano taught by working tailors: small cohorts, a machine for every student, pay in parts, and a certificate employers can verify."
        image={photos.academy}
      />
      <section className={s.hero}>
        <div className={s.heroCopy}>
          <p className={s.eyebrow}>The North Wear Academy</p>
          <h1 className={s.heroTitle}>Learn the craft from people who sew every day</h1>
          <p className={s.lead}>
            Our tutors cut and sew for customers in the same workshop where you’ll learn. You work on real garments from the first week,
            hand them in for grading, and leave with a certificate employers can verify in seconds.
          </p>
          <ul className={s.proof}>
            <li>
              <Users size={16} aria-hidden="true" /> Working tailors as tutors
            </li>
            <li>
              <Hammer size={16} aria-hidden="true" /> A machine for every student
            </li>
            <li>
              <BadgeCheck size={16} aria-hidden="true" /> Verifiable certificates
            </li>
          </ul>
        </div>
        <div className={s.heroArt}>
          <Img src={photos.academy} alt="Students at sewing machines in the North Wear workshop" ratio={4 / 5} sizes="(min-width: 1024px) 40vw, 100vw" priority />
        </div>
      </section>

      <section className={s.section} aria-labelledby="programmes-title">
        <div className={s.sectionHead}>
          <h2 id="programmes-title" className={s.sectionTitle}>
            Programmes
          </h2>
          <p className={s.sectionLead}>From your first straight seam to your own collection.</p>
        </div>

        {isLoading && (
          <div className={s.programmeList}>
            {[0, 1, 2].map((i) => (
              <div key={i} className={s.programmeRow}>
                <Skeleton height={260} radius={12} />
                <div style={{ display: 'grid', gap: 12 }}>
                  <Skeleton width={160} height={12} />
                  <Skeleton width="70%" height={32} />
                  <Skeleton height={48} />
                </div>
              </div>
            ))}
          </div>
        )}
        {isError && <EmptyState title="We couldn’t load the programmes" description="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />}
        {data && (
          <ol className={s.programmeList}>
            {data.map((p, i) => (
              <ProgrammeRow key={p.id} p={p} flip={i % 2 === 1} />
            ))}
          </ol>
        )}
      </section>

      <section className={s.steps} aria-labelledby="how-title">
        <div className={s.stepsInner}>
          <h2 id="how-title" className={s.sectionTitle}>
            How it works
          </h2>
          <ol className={s.stepList}>
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title}>
                <span className={s.stepNum}>{String(i + 1).padStart(2, '0')}</span>
                <Icon size={20} aria-hidden="true" className={s.stepIcon} />
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <VerifyBand />
    </div>
  );
}

function ProgrammeRow({ p, flip }) {
  const c = p.nextCohort;
  const parts = p.instalmentPlan.allowed && p.instalmentPlan.parts > 1 ? p.instalmentPlan.parts : 0;
  const to = `/academy/${p.slug}`;
  return (
    <li className={s.programmeRow} data-flip={flip || undefined}>
      <PrefetchLink to={to} className={s.programmeArt} tabIndex={-1} aria-hidden="true">
        <Img src={p.coverImage?.url} alt="" ratio={4 / 3} sizes="(min-width: 1024px) 45vw, 100vw" />
      </PrefetchLink>
      <div className={s.programmeCopy}>
        <p className={s.meta}>
          {p.levelLabel} · {p.durationWeeks >= 20 ? `${Math.round(p.durationWeeks / 4.3)} months` : `${p.durationWeeks} weeks`} · {p.modeLabel}
        </p>
        <h3 className={s.programmeTitle}>
          <PrefetchLink to={to}>{p.title}</PrefetchLink>
        </h3>
        <p className={s.programmeSummary}>{p.summary}</p>
        <dl className={s.facts}>
          <div>
            <dt>Fee</dt>
            <dd>
              {formatNaira(p.fee)}
              {parts > 0 && <span className={s.factNote}> or {parts} parts</span>}
            </dd>
          </div>
          <div>
            <dt>Next cohort</dt>
            <dd>{c ? cohortDates(c) : 'Dates coming soon'}</dd>
          </div>
          {c && (
            <div>
              {/* Counts down from today: the prerendered page may be a few days old. */}
              <dt suppressHydrationWarning>{startsIn(c.startDate)}</dt>
              <dd className={c.seatsLeft <= 3 ? s.urgent : undefined}>{seatsText(c)}</dd>
            </div>
          )}
        </dl>
        <Button to={to} variant="secondary" iconRight={<ArrowRight size={16} />} className={s.rowCta}>
          See the programme
        </Button>
      </div>
    </li>
  );
}

export function VerifyBand() {
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  return (
    <section className={s.verifyBand} aria-labelledby="verify-title">
      <div className={s.verifyInner}>
        <div>
          <h2 id="verify-title" className={s.verifyTitle}>
            Hiring a North Wear graduate?
          </h2>
          <p className={s.verifyText}>Every certificate carries a number. Check it here to see who it was issued to and whether it’s still valid.</p>
        </div>
        <form
          className={s.verifyForm}
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const v = value.trim().toUpperCase();
            if (v) navigate(`/verify/${encodeURIComponent(v)}`);
          }}
        >
          <label htmlFor="verify-no" className="visually-hidden">
            Certificate number
          </label>
          <input id="verify-no" className={s.verifyInput} placeholder="e.g. NWA-2026-0142" value={value} onChange={(e) => setValue(e.target.value)} autoCapitalize="characters" spellCheck={false} />
          <Button type="submit" variant="light" iconLeft={<Search size={16} />}>
            Check
          </Button>
        </form>
      </div>
    </section>
  );
}
