import { Img } from '@/components/ui/Img';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

const tiles = [
  { key: 'babban_riga', label: 'Babban Riga', area: 'a' },
  { key: 'kaftan', label: 'Kaftans', area: 'b' },
  { key: 'senator', label: 'Senator', area: 'c' },
  { key: 'suit', label: 'Suits', area: 'd' },
  { key: 'abaya', label: 'Abaya', area: 'e' },
  { key: 'bridal', label: 'Bridal', area: 'f' },
  { key: 'gown', label: 'Gowns', area: 'g' },
  { key: 'caps', label: 'Caps', area: 'h' },
];

export function CategoryMosaic() {
  const photo = useHomePhotos();
  return (
    <section className={s.mosaicSection} aria-labelledby="mosaic-title">
      <Reveal className={s.sectionHead}>
        <h2 id="mosaic-title" className={s.caps}>
          Shop by garment
        </h2>
        <p className={s.subcaps}>Every piece cut to order</p>
      </Reveal>
      <div className={s.mosaic}>
        {tiles.map((t, i) => {
          const { src, alt } = photo(`category_${t.key}`);
          return (
            <Reveal key={t.key} delay={(i % 4) * 0.05} className={s.tile} style={{ gridArea: t.area }}>
              <PrefetchLink to={`/collections?category=${t.key}`} className={s.tileLink}>
                <Img src={src} alt={alt} fill sizes="(min-width: 1024px) 25vw, 50vw" position="50% 25%" />
                <span className={s.tileLabel}>{t.label}</span>
              </PrefetchLink>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
