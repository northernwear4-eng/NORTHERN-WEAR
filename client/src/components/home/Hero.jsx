import { ArrowRight } from 'lucide-react';
import { Img } from '@/components/ui/Img';
import { SmartLink } from '@/components/layout/SmartLink';
import { photos } from '@/config/photos';
import { useSite } from '@/hooks/useSite';
import s from './Home.module.scss';

const panels = [
  {
    img: photos.heroRobe,
    alt: 'A man in a green embroidered agbada and cap holding a carved staff',
    eyebrow: 'Bespoke, cut in Kano',
    title: 'Robes that fall the way they should',
    text: 'Kaftans, babban riga and suits, drafted from your own measurements and finished by hand.',
    cta: { label: 'Book a fitting', to: '/book' },
    position: '50% 25%',
  },
  {
    img: photos.heroTryOn,
    alt: 'A man in a tan patterned agbada standing on a residential street',
    eyebrow: 'New · AI Try-On',
    title: 'See it on you first',
    text: 'Upload one full-length photo and try any style and fabric in seconds, before a single thread is cut.',
    cta: { label: 'Try it on yourself', to: '/try-on' },
    position: '50% 30%',
  },
];

/** The wording comes from Admin → Content → Home page; the photographs stay as designed. */
export function Hero() {
  const { home } = useSite();
  const shown = panels.map((p, i) => {
    const w = home?.hero?.[i];
    return w ? { ...p, eyebrow: w.eyebrow, title: w.title, text: w.text, cta: { label: w.ctaLabel, to: w.ctaTo } } : p;
  });
  return (
    <section className={s.hero} aria-label="Introduction">
      <h1 className="visually-hidden">North Wear: bespoke tailoring from Northern Nigeria</h1>
      {shown.map((p, i) => (
        <article key={i} className={s.heroPanel}>
          {/* Only the first photo is urgent: phones hide the second panel, and lazy keeps it from downloading there. */}
          <Img src={p.img} alt={p.alt} fill priority={i === 0} sizes="(min-width: 768px) 50vw, 100vw" position={p.position} />
          <div className={s.heroShade} aria-hidden="true" />
          {/* A CSS rise, not a fade: the headline is the largest paint and must be visible at once. */}
          <div className={s.heroCopy} style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
            <p className={s.heroEyebrow}>{p.eyebrow}</p>
            <h2 className={s.heroTitle}>{p.title}</h2>
            <p className={s.heroText}>{p.text}</p>
            <SmartLink to={p.cta.to} className={s.heroLink}>
              {p.cta.label} <ArrowRight size={16} aria-hidden="true" />
            </SmartLink>
          </div>
        </article>
      ))}
    </section>
  );
}
