import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck, Check } from 'lucide-react';
import { academyApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { longDate, seatsText } from '@/lib/academy';
import { photos } from '@/config/photos';
import { Seo } from '@/components/layout/Seo';
import { Button, Img, Skeleton } from '@/components/ui';
import s from './careers.module.scss';

/**
 * Apprenticeships, the traditional way into the trade: the apprentice pays a fee and learns at a
 * master's bench. The fee, payment plan and intakes come from the "Workshop Apprenticeship"
 * academy programme, so enrolling and paying use the Academy's own checkout.
 */
const PROGRAMME = 'workshop-apprenticeship';

const YEAR = [
  { when: 'Months 1–3', title: 'Finishing and pressing', text: 'Buttonholes, hems, hand-finishing and the iron. You learn what a finished garment feels like before you make one.' },
  { when: 'Months 4–6', title: 'At the fittings', text: 'You assist a master tailor with clients: measuring, pinning, writing up alterations.' },
  { when: 'Months 7–9', title: 'Sewing under supervision', text: 'Kaftans and wando from cut pieces, checked at every stage by your bench lead.' },
  { when: 'Months 10–12', title: 'Cutting your own', text: 'You cut and sew a complete kaftan set to a client’s measurements. The best apprentices are offered paid work on our bench.' },
];

const COVERS = [
  'A master tailor’s time, every working day for a year',
  'Your own machine at the bench, and every yard of practice fabric',
  'Scissors, tape and chalk that are yours to keep',
  'A North Wear certificate employers can verify online',
];

const faq = (fee) => [
  ['Why do apprentices pay?', 'It’s how the trade has always been taught in Kano: you pay for a master tailor’s time, a bench and a machine, and the fabric you practise on. You leave with a skill you can earn from for life.'],
  ['How much is it, and can I pay in parts?', fee],
  ['Do I need experience?', 'Basic machine sewing is enough. If you’ve never sewn, start with Foundations of Tailoring: graduates go straight into the next intake.'],
  ['What happens at the end?', 'You receive a certificate with a number anyone can check online. Our best apprentices are offered paid work on our bench, and every graduate can apply for our open roles.'],
  ['What are the hours?', 'Monday to Saturday, 8am to 4pm, with Fridays closing for Jumu’ah. Sunday is always off.'],
];

export default function ApprenticeshipPage() {
  const { data: p, isLoading } = useQuery({ queryKey: qk.programme(PROGRAMME), queryFn: () => academyApi.programme(PROGRAMME), staleTime: 60_000, retry: false });

  const open = p?.cohorts?.filter((c) => c.status === 'open' && c.seatsLeft > 0) || [];
  const next = open[0] || p?.cohorts?.[0] || null;
  const parts = p?.instalmentPlan?.allowed && p.instalmentPlan.parts > 1 ? p.instalmentPlan.parts : 0;
  const feeLine = p ? `${formatNaira(p.fee)}${parts ? ` · or ${parts} parts` : ''}` : 'Ask us';
  const feeAnswer = p
    ? `${formatNaira(p.fee)} for the year${parts ? `, payable in ${parts} parts: one to secure your place, then the rest spread across the year` : ''}. You pay online when you enrol.`
    : 'Send us a message or visit the workshop and we’ll talk you through the fee and the payment plan.';
  const canEnrol = next && next.status === 'open' && next.seatsLeft > 0;

  return (
    <div className={s.page}>
      <Seo
        title="Apprenticeships"
        description="A 12-month tailoring apprenticeship at North Wear in Kano: learn at the bench beside master tailors, pay in parts, and finish with a verifiable certificate."
        image={photos.academy}
      />

      <section className={s.hero}>
        <div className={s.heroCopy}>
          <p className={s.eyebrow}>Apprenticeships</p>
          <h1 className={s.heroTitle}>A year at the bench</h1>
          <p className={s.lead}>
            Learn the trade the way Kano tailors always have. For a fee, you spend twelve months beside our master tailors on real garments, from the iron on
            your first day to cutting your own kaftans by the last.
          </p>
          <div className={s.heroActions}>
            {isLoading ? (
              <Skeleton width={200} height={44} radius={999} />
            ) : canEnrol ? (
              <Button to={`/academy/enrol/${next.id}`} iconRight={<ArrowRight size={16} />}>
                Reserve your place
              </Button>
            ) : p ? (
              <Button to={`/academy/${p.slug}`} iconRight={<ArrowRight size={16} />}>
                See dates and fees
              </Button>
            ) : (
              <Button to="/contact">Ask about the next intake</Button>
            )}
            <Button to="/academy/foundations-of-tailoring" variant="secondary">
              Never sewn? Start with Foundations
            </Button>
          </div>
          {next && (
            <p className={s.muted} suppressHydrationWarning>
              {next.name} · starts {longDate(next.startDate)} · {seatsText(next)}
            </p>
          )}
        </div>
        <div className={s.heroArt}>
          <Img src={photos.academy} alt="Apprentices at sewing machines" ratio={4 / 5} sizes="(min-width: 1024px) 40vw, 100vw" priority />
        </div>
      </section>

      <section className={s.section} aria-labelledby="facts-title">
        <h2 id="facts-title" className="visually-hidden">
          At a glance
        </h2>
        <dl className={s.facts2}>
          <div>
            <dt>Length</dt>
            <dd>12 months</dd>
          </div>
          <div>
            <dt>Fee</dt>
            <dd>{isLoading ? <Skeleton width={140} height={22} /> : feeLine}</dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>Our Kano workshop</dd>
          </div>
        </dl>
      </section>

      <section className={s.section} aria-labelledby="covers-title">
        <div className={s.sectionHead}>
          <h2 id="covers-title" className={s.sectionTitle}>
            What your fee covers
          </h2>
        </div>
        <ul className={s.covers}>
          {COVERS.map((c) => (
            <li key={c}>
              <Check size={18} aria-hidden="true" /> {c}
            </li>
          ))}
        </ul>
      </section>

      <section className={s.section} aria-labelledby="year-title">
        <div className={s.sectionHead}>
          <h2 id="year-title" className={s.sectionTitle}>
            Your year
          </h2>
        </div>
        <ol className={s.timeline}>
          {YEAR.map((y) => (
            <li key={y.when}>
              <span className={s.when}>{y.when}</span>
              <h3>{y.title}</h3>
              <p>{y.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={s.band} aria-labelledby="grad-title">
        <div className={s.bandInner}>
          <div className={s.bandArt}>
            <Img src={photos.academyDetail} alt="Close-up of embroidery under a lamp" ratio={3 / 2} sizes="(min-width: 1024px) 40vw, 100vw" />
          </div>
          <div>
            <p className={s.bandEyebrow}>
              <BadgeCheck size={14} aria-hidden="true" /> Academy graduates
            </p>
            <h2 id="grad-title" className={s.bandTitle}>
              Finished a short course? Go straight in.
            </h2>
            <p className={s.bandText}>
              Graduates of Foundations of Tailoring or the Masterclass skip the sewing test and can join the next intake directly. Bring your certificate number when
              you enrol.
            </p>
            <Button to="/academy" variant="light">
              See Academy courses
            </Button>
          </div>
        </div>
      </section>

      <section className={s.section} aria-labelledby="faq-title">
        <div className={s.sectionHead}>
          <h2 id="faq-title" className={s.sectionTitle}>
            Questions
          </h2>
        </div>
        <div className={s.faq}>
          {faq(feeAnswer).map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
