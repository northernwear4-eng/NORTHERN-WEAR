/**
 * The Market's front page, told like a fashion house tells it: a full-bleed photograph, the
 * shelves as a rail of portraits, the edit, the Cloth Room (where cloth becomes a garment) and a
 * quiet row of services. The product listing itself lives in MarketPage.
 */
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { marketApi, qk } from '@/lib/endpoints';
import { photos } from '@/config/photos';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Img } from '@/components/ui/Img';
import { Reveal } from '@/components/home/Reveal';
import { ProductCard } from './ProductCard';
import s from './MarketSections.module.scss';

const HERO = {
  main: {
    src: photos.categories.kaftan,
    alt: 'A man in a pale pink kaftan, ready to wear from the Market',
  },
  side: { src: photos.fabrics, alt: 'Rolls of cloth on the workshop shelves' },
};

/** Full-bleed opening: one strong photograph and the two ways into the Market. */
export function MarketHero({ clothShelf }) {
  return (
    <section className={s.hero} aria-labelledby="market-title">
      <div className={s.heroMain}>
        <Img src={HERO.main.src} alt={HERO.main.alt} fill priority sizes="(min-width: 768px) 60vw, 100vw" position="50% 30%" />
        <div className={s.heroShade} aria-hidden="true" />
        <div className={s.heroCopy}>
          <p className={s.heroEyebrow}>North Wear · The Market</p>
          <h1 id="market-title" className={s.heroTitle}>
            Ready to wear, ready to cut
          </h1>
          <p className={s.heroText}>
            Robes finished in our Kano workshop, the cloth they’re cut from by the yard, and the
            caps that finish them. Take the cloth as it is, or let us sew it for you.
          </p>
          <div className={s.heroLinks}>
            <PrefetchLink to="/market/c/ready-to-wear" className={s.heroLink}>
              Ready to wear <ArrowRight size={15} aria-hidden="true" />
            </PrefetchLink>
            <PrefetchLink
              to={clothShelf ? `/market/c/${clothShelf}` : '/market#products'}
              className={s.heroLink}
            >
              Cloth by the yard <ArrowRight size={15} aria-hidden="true" />
            </PrefetchLink>
          </div>
        </div>
      </div>
      <div className={s.heroSide} aria-hidden="true">
        <Img src={HERO.side.src} alt="" fill sizes="40vw" position="50% 50%" />
        <p className={s.heroCaption}>Shadda, brocade and lace, cut to the yard</p>
      </div>
    </section>
  );
}

/** Small-caps label, serif title and an optional link: the head of every section. */
function SectionHead({ eyebrow, title, id, action, children }) {
  return (
    <div className={s.head}>
      <div>
        {eyebrow && <p className={s.eyebrow}>{eyebrow}</p>}
        <h2 id={id} className={s.title}>
          {title}
        </h2>
      </div>
      {action}
      {children}
    </div>
  );
}

/** The shelves as a rail of portrait photographs; arrows on desktop, a swipe on phones. */
export function ShelfRail({ categories }) {
  const rail = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const measure = () => {
    const el = rail.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft < 8,
      end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8,
    });
  };
  useEffect(measure, [categories.length]);

  const page = (dir) => {
    const el = rail.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  return (
    <section className={s.shelves} aria-labelledby="shelves-title">
      <SectionHead eyebrow={`${categories.length} shelves`} title="Shop by shelf" id="shelves-title">
        <div className={s.arrows}>
          <button
            type="button"
            className={s.arrow}
            onClick={() => page(-1)}
            disabled={edges.start}
            aria-label="Previous shelves"
          >
            <ArrowLeft size={18} />
          </button>
          <button
            type="button"
            className={s.arrow}
            onClick={() => page(1)}
            disabled={edges.end}
            aria-label="More shelves"
          >
            <ArrowRight size={18} />
          </button>
        </div>
      </SectionHead>
      <ul className={s.rail} ref={rail} onScroll={measure}>
        {categories.map((c, i) => (
          <li key={c.id} className={s.shelf}>
            <PrefetchLink to={`/market/c/${c.slug}`} className={s.shelfLink}>
              <span className={s.shelfImg}>
                <Img
                  src={c.image?.url}
                  alt=""
                  ratio={3 / 4}
                  sizes="(min-width: 1024px) 22vw, (min-width: 640px) 34vw, 68vw"
                  priority={i < 2}
                />
              </span>
              <span className={s.shelfName}>{c.name}</span>
              <span className={s.shelfMeta}>
                {c.count} {c.count === 1 ? 'piece' : 'pieces'}
                {c.defaultUnit === 'yard' ? ' · by the yard' : ''}
              </span>
            </PrefetchLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Staff picks: four pieces the cutters would choose themselves. */
export function TheEdit() {
  const { data } = useQuery({
    queryKey: qk.marketProducts({ featured: '1', limit: 4 }),
    queryFn: () => marketApi.products({ featured: '1', limit: 4 }),
    staleTime: 5 * 60_000,
  });
  const picks = data?.data || [];
  if (picks.length < 2) return null;
  return (
    <section className={s.edit} aria-labelledby="edit-title">
      <SectionHead eyebrow="Chosen by our cutters" title="The edit" id="edit-title" />
      <div className={s.editGrid}>
        {picks.map((p) => (
          <ProductCard key={p.id} product={p} sizes="(min-width: 1024px) 25vw, 50vw" />
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  ['Choose the cloth', 'Any shadda, brocade, lace or atiku sold by the yard.'],
  ['Pick a style', 'We show the sewing charge and how many yards it takes.'],
  ['Send your measurements', 'Use a saved set, or come in and we’ll take them.'],
];

/** "Sew it for me", explained once: cloth bought here can leave as a finished garment. */
export function ClothRoom({ clothShelves }) {
  return (
    <section className={s.room} aria-labelledby="room-title">
      <div className={s.roomImg}>
        <Img
          src={photos.cuttingTable}
          alt="A tailor cutting cloth on the workshop table"
          ratio={4 / 5}
          sizes="(min-width: 768px) 50vw, 100vw"
          position="50% 40%"
        />
      </div>
      <Reveal className={s.roomCopy}>
        <p className={s.eyebrow}>The Cloth Room · Sew it for me</p>
        <h2 id="room-title" className={s.roomTitle}>
          Choose the cloth. We’ll make it up.
        </h2>
        <p className={s.roomText}>
          Buy any cloth by the yard and take it home as it is, or ask us to sew it first. Your tailor
          cuts it to your measurements and sends the finished garment, not the parcel of cloth.
        </p>
        <ol className={s.steps}>
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span className={s.stepNo}>{String(i + 1).padStart(2, '0')}</span>
              <span>
                <strong>{title}</strong>
                {text}
              </span>
            </li>
          ))}
        </ol>
        {clothShelves.length > 0 && (
          <p className={s.roomLinks}>
            {clothShelves.map((c) => (
              <PrefetchLink key={c.id} to={`/market/c/${c.slug}`} className={s.textLink}>
                {c.name}
              </PrefetchLink>
            ))}
          </p>
        )}
      </Reveal>
    </section>
  );
}

const SERVICES = [
  ['Packed in two days', 'Ready-made pieces and cut cloth leave the workshop within two days.'],
  ['Delivered across Nigeria', 'Or collect free from Bompai, Kano, and try it on at the counter.'],
  ['Cut to the yard', 'Ask for exactly the length you need, from the shelf’s minimum.'],
  ['Sewn to measure', 'Any cloth by the yard can be made up into one of our styles.'],
];

/** Four quiet promises at the foot of the page. */
export function ServicesStrip() {
  return (
    <section className={s.services} aria-label="Our promises">
      <ul>
        {SERVICES.map(([title, text]) => (
          <li key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
