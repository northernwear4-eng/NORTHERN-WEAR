import { ArrowRight } from 'lucide-react';
import { Img } from '@/components/ui/Img';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { photos } from '@/config/photos';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

const services = [
  {
    img: photos.bespoke,
    alt: 'A tailor in a white shirt working at a sewing machine',
    title: 'Hand-finished bespoke',
    meta: '4–6 weeks · two fittings',
    text: 'A paper pattern drafted for your body alone, then cut, basted and fitted on you before the final sewing. For babban riga, suits and bridal, this is the only way we work.',
    link: { label: 'About bespoke', to: '/collections' },
  },
  {
    img: photos.measure,
    alt: 'Hands drawing on a clothing pattern with chalk',
    title: 'Made to measure',
    meta: '10–14 days · from ₦45,000',
    text: 'Our proven patterns adjusted to your measurements. Ideal for kaftans, senators and shirts. Measure yourself with our guide or let us do it at the workshop.',
    link: { label: 'Start with a style', to: '/collections' },
  },
  {
    img: photos.cutting,
    alt: 'Tailoring scissors and a tape measure on white cloth',
    title: 'Weddings & group orders',
    meta: 'From 5 to 50 garments',
    text: 'Matching looks for the groom’s friends or the family at Sallah, with one fitting day, one point of contact and everything delivered together, on time.',
    link: { label: 'Plan a group order', to: '/book' },
  },
];

export function Services() {
  return (
    <section className={s.services} aria-labelledby="services-title">
      <h2 id="services-title" className="visually-hidden">
        How we can make for you
      </h2>
      <div className={s.servicesGrid}>
        {services.map((sv, i) => (
          <Reveal key={sv.title} delay={i * 0.08} as="article" className={s.service}>
            <Img src={sv.img} alt={sv.alt} ratio={4 / 5} sizes="(min-width: 768px) 33vw, 100vw" />
            <h3 className={s.serviceTitle}>{sv.title}</h3>
            <p className={s.serviceMeta}>{sv.meta}</p>
            <p className={s.serviceText}>{sv.text}</p>
            <PrefetchLink to={sv.link.to} className={s.textLink}>
              {sv.link.label} <ArrowRight size={14} aria-hidden="true" />
            </PrefetchLink>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
