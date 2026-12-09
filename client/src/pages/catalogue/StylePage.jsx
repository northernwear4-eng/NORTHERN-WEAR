import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { CalendarDays, Check, ChevronRight, Clock, Ruler, Scissors } from 'lucide-react';
import { STYLE_CATEGORY_LABELS, OCCASION_LABELS } from '@northwear/shared/constants';
import { catalogueApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { sewingFor } from '@northwear/shared/pricing';
import { Seo } from '@/components/layout/Seo';
import { productLd, breadcrumbLd } from '@/lib/seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Img } from '@/components/ui/Img';
import { Skeleton } from '@/components/ui/Skeleton';
import { StyleCard } from '@/components/catalogue/StyleCard';
import { TryOnButton } from '@/components/catalogue/TryOnButton';
import { WishlistButton } from '@/components/commerce/WishlistButton';
import { StyleReviews } from '@/components/catalogue/StyleReviews';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import s from './style.module.scss';

export const styleQuery = (slug) => ({ queryKey: qk.style(slug), queryFn: () => catalogueApi.style(slug), staleTime: 5 * 60_000 });

function Gallery({ style }) {
  const images = style.images?.length ? style.images : [{ url: '', alt: style.name }];
  const [active, setActive] = useState(0);
  const track = useRef(null);

  // Phones: swipeable track; keep the dots in sync with the scroll position.
  const onScroll = () => {
    const el = track.current;
    if (el) setActive(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (i) => {
    setActive(i);
    const el = track.current;
    if (el && el.scrollWidth > el.clientWidth) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };

  return (
    <div className={s.gallery}>
      <div className={s.track} ref={track} onScroll={onScroll}>
        {images.map((img, i) => (
          <div key={img.url || i} className={clsx(s.slide, i === active && s.slideOn)} style={i === 0 ? { viewTransitionName: `style-${style.slug}` } : undefined}>
            <Img src={img.url} alt={img.alt || `${style.name}, photo ${i + 1}`} ratio={4 / 5} sizes="(min-width: 1024px) 55vw, 100vw" priority={i === 0} />
          </div>
        ))}
      </div>
      {images.length > 1 && (
        <>
          <div className={s.dots} aria-hidden="true">
            {images.map((_, i) => (
              <span key={i} className={clsx(s.dot, i === active && s.dotOn)} />
            ))}
          </div>
          <div className={s.thumbs} role="tablist" aria-label="Photos">
            {images.map((img, i) => (
              <button key={img.url || i} type="button" role="tab" aria-selected={i === active} aria-label={`Photo ${i + 1}`} className={clsx(s.thumb, i === active && s.thumbOn)} onClick={() => go(i)}>
                <Img src={img.url} alt="" ratio={4 / 5} sizes="88px" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function StyleSkeleton() {
  return (
    <div className={s.layout} aria-busy="true" aria-label="Loading style">
      <Skeleton height="min(70vh, 720px)" radius={12} />
      <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
        <Skeleton height={14} width="30%" />
        <Skeleton height={44} width="85%" />
        <Skeleton height={20} width="40%" />
        <Skeleton lines={4} />
        <Skeleton height={48} radius={6} />
      </div>
    </div>
  );
}

export default function StylePage() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const { data: style, isLoading, isError, error } = useQuery(styleQuery(slug));
  const [openGroup, setOpenGroup] = useState(0);

  useEffect(() => setOpenGroup(0), [slug]);

  if (isLoading) return <StyleSkeleton />;
  if (isError) {
    return (
      <div className={s.page}>
        <EmptyState title={error.status === 404 ? 'This style has moved on' : "We couldn't load this style"} description={error.message} action={<Button to="/collections">Browse all styles</Button>} />
      </div>
    );
  }

  const fabrics = style.allowedFabrics || [];
  const fabricId = params.get('fabric');
  const fabric = fabrics.find((f) => String(f._id) === fabricId) || fabrics.find((f) => String(f._id) === style.defaultFabric) || fabrics[0];
  const exact = new Set(style.tryOn?.exactFabrics || []);
  const canTry = style.tryOn?.available;
  const pickFabric = (id) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set('fabric', id);
        return n;
      },
      { replace: true, preventScrollReset: true }
    );

  return (
    <>
      <Seo
        title={style.name}
        description={style.description?.slice(0, 155)}
        image={style.images?.[0]?.url}
        type="product"
        jsonLd={[productLd(style), breadcrumbLd([['Collections', '/collections'], [STYLE_CATEGORY_LABELS[style.category], `/collections?category=${style.category}`], [style.name]])]}
      />
      <div className={s.page}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <PrefetchLink to="/collections">Collections</PrefetchLink>
          <ChevronRight size={14} aria-hidden="true" />
          <PrefetchLink to={`/collections?category=${style.category}`}>{STYLE_CATEGORY_LABELS[style.category]}</PrefetchLink>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">{style.name}</span>
        </nav>

        <div className={s.layout}>
          <Gallery style={style} />

          <div className={s.info}>
            <p className={s.eyebrow}>{STYLE_CATEGORY_LABELS[style.category]}</p>
            <div className={s.nameRow}>
              <h1 className={s.name}>{style.name}</h1>
              <WishlistButton styleId={style.id} styleName={style.name} variant="text" />
            </div>
            <p className={s.price}>
              From {formatNaira(style.basePrice)}
              <span className={s.priceNote}> · fabric, tailoring and finishing included</span>
            </p>
            <ul className={s.facts}>
              <li>
                <Clock size={16} aria-hidden="true" /> Ready in about {style.turnaroundDays} days
              </li>
              <li>
                <Ruler size={16} aria-hidden="true" /> Cut to your measurements
              </li>
              {style.occasions?.length > 0 && (
                <li>
                  <CalendarDays size={16} aria-hidden="true" /> {style.occasions.map((o) => OCCASION_LABELS[o] || o).join(', ')}
                </li>
              )}
            </ul>

            {style.description && <p className={s.desc}>{style.description}</p>}

            {fabrics.length > 0 && (
              <fieldset className={s.fabrics}>
                <legend className={s.label}>
                  Fabric: <strong>{fabric?.name}</strong>
                  {fabric && !fabric.inStock && <span className={s.low}> · made to order</span>}
                </legend>
                <div className={s.swatches}>
                  {fabrics.map((f) => {
                    const on = String(f._id) === String(fabric?._id);
                    return (
                      <label key={f._id} className={s.swatch} title={f.name}>
                        <input type="radio" name="fabric" className="visually-hidden" checked={on} onChange={() => pickFabric(String(f._id))} />
                        <FabricSwatch fabric={f} size={38} selected={on} />
                        <span className="visually-hidden">
                          {f.name}, {f.material}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {fabric && (
                  <p className={s.fabricMeta}>
                    {fabric.material}
                    {fabric.origin ? ` · ${fabric.origin}` : ''} ·{' '}
                    <PrefetchLink to={`/fabrics/${fabric.slug}`} className={s.inlineLink}>
                      About this fabric
                    </PrefetchLink>
                    {canTry && exact.has(String(fabric._id)) && (
                      <span className={s.exact}>
                        <Check size={13} aria-hidden="true" /> Try-on shows this exact fabric
                      </span>
                    )}
                  </p>
                )}
              </fieldset>
            )}

            <div className={s.ctas}>
              {canTry && <TryOnButton styleSlug={style.slug} fabricId={fabric ? String(fabric._id) : undefined} variant="primary" size="lg" fullWidth />}
              <Button to={`/customise/${style.slug}${fabric ? `?fabric=${fabric._id}` : ''}`} variant={canTry ? 'secondary' : 'primary'} size="lg" fullWidth iconLeft={<Scissors size={16} />}>
                Customise
              </Button>
            </div>
            <p className={s.book}>
              Prefer to see fabrics in person? <PrefetchLink to="/book">Book a fitting at the workshop</PrefetchLink>
            </p>
            {sewingFor(style) && (
              <p className={s.book}>
                Have your own fabric? We’ll make it from yours for {formatNaira(sewingFor(style).price)}.{' '}
                <PrefetchLink to={`/customise/${style.slug}`}>Choose it in Customise</PrefetchLink>
              </p>
            )}

            {(style.details?.length > 0 || style.optionGroups?.length > 0) && (
              <div className={s.accordion}>
                {style.details?.length > 0 && (
                  <details open={openGroup === 0} onToggle={(e) => e.currentTarget.open && setOpenGroup(0)}>
                    <summary>The details</summary>
                    <ul className={s.detailList}>
                      {style.details.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </details>
                )}
                {style.optionGroups?.length > 0 && (
                  <details open={openGroup === 1} onToggle={(e) => e.currentTarget.open && setOpenGroup(1)}>
                    <summary>Make it yours</summary>
                    <dl className={s.options}>
                      {style.optionGroups.map((g) => (
                        <div key={g.key}>
                          <dt>{g.label}</dt>
                          <dd>{g.options.map((o) => (o.priceDelta ? `${o.label} (+${formatNaira(o.priceDelta)})` : o.label)).join(' · ')}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
                <details open={openGroup === 2} onToggle={(e) => e.currentTarget.open && setOpenGroup(2)}>
                  <summary>Fitting and delivery</summary>
                  <p className={s.detailText}>
                    Send your measurements online or have them taken at the workshop. We cut, sew and finish in about {style.turnaroundDays} days, with a free adjustment within 30 days. Collect in Kano or have it delivered anywhere in Nigeria.
                  </p>
                </details>
              </div>
            )}

            {style.collections?.length > 0 && (
              <p className={s.inCollections}>
                In{' '}
                {style.collections.map((c, i) => (
                  <span key={c.slug}>
                    {i > 0 && ', '}
                    <PrefetchLink to={`/collections/${c.slug}`}>{c.name}</PrefetchLink>
                  </span>
                ))}
              </p>
            )}
          </div>
        </div>

        <StyleReviews slug={style.slug} />

        {style.related?.length > 0 && (
          <section className={s.related} aria-labelledby="related-title">
            <h2 id="related-title" className={s.relatedTitle}>
              You may also like
            </h2>
            <div className={s.relatedGrid}>
              {style.related.map((r) => (
                <StyleCard key={r.id} style={r} sizes="(min-width: 1024px) 25vw, 50vw" />
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Phones: the two buttons that matter stay in reach. */}
      <div className={s.sticky} data-sticky-cta>
        <div>
          <p className={s.stickyName}>{style.name}</p>
          <p className={s.stickyPrice}>From {formatNaira(style.basePrice)}</p>
        </div>
        {canTry ? (
          <TryOnButton styleSlug={style.slug} fabricId={fabric ? String(fabric._id) : undefined} variant="primary">
            Try it on
          </TryOnButton>
        ) : (
          <Button to={`/customise/${style.slug}`} variant="primary">
            Customise
          </Button>
        )}
      </div>
    </>
  );
}
