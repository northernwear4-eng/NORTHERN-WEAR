import { Img } from '@/components/ui/Img';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { photos } from '@/config/photos';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

const tiles = [
  { key: 'babban_riga', label: 'Babban Riga', area: 'a', alt: 'Man in a flowing white robe' },
  { key: 'kaftan', label: 'Kaftans', area: 'b', alt: 'Man in a soft pink kaftan' },
  { key: 'senator', label: 'Senator', area: 'c', alt: 'Man in a tailored senator outfit' },
  { key: 'suit', label: 'Suits', area: 'd', alt: 'Man in a grey suit' },
  { key: 'abaya', label: 'Abaya', area: 'e', alt: 'Woman in a blue satin kaftan and headwrap' },
  { key: 'bridal', label: 'Bridal', area: 'f', alt: 'Woman in an embellished red gown' },
  { key: 'gown', label: 'Gowns', area: 'g', alt: 'Woman in a printed African gown' },
  { key: 'caps', label: 'Caps', area: 'h', alt: 'Man in a white shirt and cap' },
];

export function CategoryMosaic() {
  return (
    <section className={s.mosaicSection} aria-labelledby="mosaic-title">
      <Reveal className={s.sectionHead}>
        <h2 id="mosaic-title" className={s.caps}>
          Shop by garment
        </h2>
        <p className={s.subcaps}>Every piece cut to order</p>
      </Reveal>
      <div className={s.mosaic}>
        {tiles.map((t, i) => (
          <Reveal key={t.key} delay={(i % 4) * 0.05} className={s.tile} style={{ gridArea: t.area }}>
            <PrefetchLink to={`/collections?category=${t.key}`} className={s.tileLink}>
              <Img src={photos.categories[t.key]} alt={t.alt} fill sizes="(min-width: 1024px) 25vw, 50vw" position="50% 25%" />
              <span className={s.tileLabel}>{t.label}</span>
            </PrefetchLink>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
