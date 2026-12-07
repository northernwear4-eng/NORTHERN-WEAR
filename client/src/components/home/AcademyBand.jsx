import { Img } from '@/components/ui/Img';
import { Button } from '@/components/ui/Button';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

const programmes = [
  { name: 'Foundations of Tailoring', meta: '8 weeks · beginners · in person' },
  { name: 'Kaftan & Babban Riga Masterclass', meta: '6 weeks · for working tailors' },
  { name: 'Pattern Drafting & Design Diploma', meta: '6 months · hybrid' },
];

export function AcademyBand() {
  const art = useHomePhotos()('academy');
  return (
    <section className={s.academy} aria-labelledby="academy-title">
      <div className={s.academyArt}>
        <Img src={art.src} alt={art.alt} fill sizes="(min-width: 1024px) 55vw, 100vw" />
      </div>
      <Reveal className={s.academyCopy}>
        <p className={s.eyebrowGold}>The North Wear Academy</p>
        <h2 id="academy-title" className={s.sectionTitle}>
          Learn the craft from the people who do it every day
        </h2>
        <p className={s.bodyText}>
          Our tutors are working tailors. You learn on industrial machines in our workshop, submit real garments for grading, and finish with a
          certificate employers can verify online. Instalments available.
        </p>
        <ul className={s.programmeList}>
          {programmes.map((p) => (
            <li key={p.name}>
              <span className={s.programmeName}>{p.name}</span>
              <span className={s.programmeMeta}>{p.meta}</span>
            </li>
          ))}
        </ul>
        <Button to="/academy" variant="secondary">
          Explore programmes
        </Button>
      </Reveal>
    </section>
  );
}
