import { ArrowRight } from 'lucide-react';
import { Img } from '@/components/ui/Img';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

export function WeddingFeature() {
  const photo = useHomePhotos();
  const main = photo('weddingMain');
  const side = photo('weddingSide');
  return (
    <section className={s.feature} aria-labelledby="wedding-title">
      <div className={s.featureImages}>
        <Img src={main.src} alt={main.alt} ratio={4 / 5} sizes="(min-width: 1024px) 28vw, 60vw" className={s.featureMain} position="50% 20%" />
        <Img src={side.src} alt={side.alt} ratio={3 / 4} sizes="(min-width: 1024px) 18vw, 40vw" className={s.featureSide} position="50% 20%" />
      </div>
      <Reveal className={s.featureCopy}>
        <h2 id="wedding-title" className={s.caps}>
          For the kamu, the fatiha and the walima
        </h2>
        <p className={s.featureText}>
          A wedding is three or four outfits, two families and one date that will not move. We plan the whole wardrobe with you: matching
          fabrics for the couple, coordinated colours for the families, and a group fitting day for the groom’s friends.
        </p>
        <p className={s.featureText}>
          Our women-led atelier handles abayas, gowns and bridal pieces, with three fittings for the bride so it is perfect on the day.
        </p>
        <PrefetchLink to="/collections/the-wedding-party" className={s.textLink}>
          Explore the wedding collection <ArrowRight size={14} aria-hidden="true" />
        </PrefetchLink>
      </Reveal>
    </section>
  );
}
