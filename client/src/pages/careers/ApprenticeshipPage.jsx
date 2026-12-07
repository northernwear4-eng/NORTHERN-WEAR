import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BadgeCheck } from 'lucide-react';
import { careersApi, qk } from '@/lib/endpoints';
import { closesText, TALENT_POOL } from '@/lib/careers';
import { photos } from '@/config/photos';
import { Seo } from '@/components/layout/Seo';
import { Button, Img, Skeleton } from '@/components/ui';
import s from './careers.module.scss';

const YEAR = [
  { when: 'Months 1–3', title: 'Finishing and pressing', text: 'Buttonholes, hems, hand-finishing and the iron. You learn what a finished garment feels like before you make one.' },
  { when: 'Months 4–6', title: 'At the fittings', text: 'You assist a master tailor with clients: measuring, pinning, writing up alterations.' },
  { when: 'Months 7–9', title: 'Sewing under supervision', text: 'Kaftans and wando from cut pieces, checked at every stage by your bench lead.' },
  { when: 'Months 10–12', title: 'Cutting your own', text: 'You cut and sew complete kaftans for real orders. The best apprentices are offered a place on the bench.' },
];

const FAQ = [
  ['Is it paid?', 'Yes. Apprentices receive a monthly stipend, lunch every working day, and a set of tools that are yours to keep.'],
  ['Do I need experience?', 'Basic machine sewing is enough. We look at what you’ve made, however simple, and at how carefully you made it.'],
  ['I finished an Academy course. Does that help?', 'Yes. Enter your certificate number when you apply and your application is marked Verified Graduate. Graduates go straight to the practical test.'],
  ['What happens after I apply?', 'A master tailor looks at your photos within a week or two. If it’s a fit, we invite you for a morning at the bench, then a short conversation.'],
  ['What are the hours?', 'Monday to Saturday, 8am to 4pm, with Fridays closing for Jumu’ah. Sunday is always off.'],
];

export default function ApprenticeshipPage() {
  const { data, isLoading } = useQuery({ queryKey: qk.jobs({ type: 'apprenticeship' }), queryFn: () => careersApi.jobs({ type: 'apprenticeship' }), staleTime: 60_000 });
  const open = data?.jobs || [];

  return (
    <div className={s.page}>
      <Seo title="Apprenticeships" description="A paid 12-month tailoring apprenticeship at North Wear in Kano. Academy graduates are fast-tracked." image={photos.academy} />

      <section className={s.hero}>
        <div className={s.heroCopy}>
          <p className={s.eyebrow}>Apprenticeships</p>
          <h1 className={s.heroTitle}>A paid year at the bench</h1>
          <p className={s.lead}>
            Twelve months learning beside our master tailors, on real orders for real clients. You’ll start with the iron and finish cutting your own kaftans.
          </p>
          <div className={s.heroActions}>
            {isLoading ? (
              <Skeleton width={200} height={44} radius={999} />
            ) : open[0] ? (
              <Button to={`/careers/${open[0].slug}`} iconRight={<ArrowRight size={16} />}>
                Apply now
              </Button>
            ) : (
              <Button to={`/careers/apply/${TALENT_POOL}`}>Tell us you’re interested</Button>
            )}
            <Button to="/academy" variant="secondary">
              Not ready yet? Try the Academy
            </Button>
          </div>
          {open[0] && (
            <p className={s.muted} suppressHydrationWarning>
              {open[0].title}
              {open[0].closesAt ? ` · ${closesText(open[0].closesAt)}` : ''}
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
            <dt>Pay</dt>
            <dd>Monthly stipend</dd>
          </div>
          <div>
            <dt>Where</dt>
            <dd>Our Kano workshop</dd>
          </div>
        </dl>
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
              <BadgeCheck size={14} aria-hidden="true" /> Verified Graduates
            </p>
            <h2 id="grad-title" className={s.bandTitle}>
              Studied at the Academy? Skip the queue.
            </h2>
            <p className={s.bandText}>
              Enter your certificate number on the application and we check it automatically. Verified graduates go straight to the practical test.
            </p>
            <Button to="/verify" variant="light">
              Find your certificate number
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
          {FAQ.map(([q, a]) => (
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
