import { MapPin, MessageCircle, Phone } from 'lucide-react';
import { whatsappLink } from '@/config/site';
import { useSite } from '@/hooks/useSite';
import { Button } from '@/components/ui/Button';
import { Img } from '@/components/ui/Img';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

export function VisitUs() {
  const site = useSite();
  const workshop = useHomePhotos()('visit');
  return (
    <section className={s.visit} aria-labelledby="visit-title">
      <Reveal className={s.sectionHead}>
        <h2 id="visit-title" className={s.caps}>
          Visit the workshop
        </h2>
        <p className={s.subcaps}>Tea is always on</p>
      </Reveal>
      <div className={s.visitGrid}>
        <Img  src={workshop.src} alt={workshop.alt} ratio={4 / 5} sizes="(min-width: 1024px) 30vw, 100vw" />
        <div className={s.visitInfo}>
          <p className={s.bodyText}>
            Come and feel the fabrics, see work in progress on the benches, and talk through what you have in mind. Walk-ins are welcome; book
            ahead for measurements so a stylist is free.
          </p>
          <div className={s.visitBlock}>
            <MapPin size={18} aria-hidden="true" />
            <address>
              {site.address.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </address>
          </div>
          <dl className={s.visitHours}>
            {site.hours.map(([d, h]) => (
              <div key={d}>
                <dt>{d}</dt>
                <dd>{h}</dd>
              </div>
            ))}
          </dl>
          <p className={s.visitNote}>On Fridays we open after Jumu'ah prayers.</p>
          <div className={s.visitActions}>
            <Button to="/book">Book a visit</Button>
            <Button href={whatsappLink('Salam, I would like to visit the workshop.')} variant="secondary" iconLeft={<MessageCircle />} target="_blank" rel="noreferrer">
              WhatsApp
            </Button>
            <Button href={`tel:${site.phone.replace(/\s/g, '')}`} variant="ghost" iconLeft={<Phone />}>
              Call
            </Button>
          </div>
        </div>
        <div className={s.map}>
          <iframe
            title={`Map showing North Wear in ${site.city}`}
            src={`https://www.google.com/maps?q=${encodeURIComponent(site.mapQuery)}&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>
    </section>
  );
}
