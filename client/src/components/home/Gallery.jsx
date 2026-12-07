import { Instagram } from 'lucide-react';
import { Img } from '@/components/ui/Img';
import { useSite } from '@/hooks/useSite';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import s from './Home.module.scss';

const LOOKS = ['gallery1', 'gallery2', 'gallery3', 'gallery4', 'gallery5', 'gallery6'];

export function Gallery() {
  const site = useSite();
  const photo = useHomePhotos();
  return (
    <section className={s.gallery} aria-labelledby="gallery-title">
      <div className={s.sectionHead}>
        <h2 id="gallery-title" className={s.sectionTitle}>
          Worn by you
        </h2>
        <p className={s.bodyText}>
          Tag <a href={site.social.instagram} target="_blank" rel="noreferrer">@northwear</a> and we might feature your look.
        </p>
      </div>
      <ul className={s.galleryRow}>
        {LOOKS.map((slot, i) => (
          <li key={slot}>
            <a href={site.social.instagram} target="_blank" rel="noreferrer" className={s.galleryItem} aria-label={`Client look ${i + 1} on Instagram`}>
              <Img src={photo(slot).src} alt="" ratio={4 / 5} sizes="(min-width: 1024px) 16vw, 45vw" position="50% 25%" />
              <span className={s.galleryHover} aria-hidden="true">
                <Instagram size={20} />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
