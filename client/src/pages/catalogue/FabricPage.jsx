import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowRight, CalendarDays, Camera, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { assetUrl } from '@/lib/api';
import { imageUrl } from '@/lib/media';
import { catalogueApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Img } from '@/components/ui/Img';
import { Skeleton } from '@/components/ui/Skeleton';
import { StyleCard } from '@/components/catalogue/StyleCard';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import s from './fabrics.module.scss';

export const fabricQuery = (slug) => ({ queryKey: qk.fabric(slug), queryFn: () => catalogueApi.fabric(slug), staleTime: 5 * 60_000 });

/**
 * The fabric's pictures: its photos first (the cloth on the roll, draped, made up),
 * then the close-up of the weave, with thumbnails to switch between them. A fabric
 * with no pictures shows its drawn swatch.
 */
function FabricGallery({ fabric: f }) {
  const pictures = [...(f.images || []), ...(f.swatch?.url ? [f.swatch] : [])];
  const [shown, setShown] = useState(0);
  if (!pictures.length) {
    return (
      <div className={s.detailSwatch}>
        <FabricSwatch fabric={f} size="100%" className={s.bigSwatch} />
      </div>
    );
  }
  const altFor = (p, i) => p.alt || (p === f.swatch ? `${f.name}, close up` : `${f.name}, photo ${i + 1}`);
  return (
    <div className={s.gallery}>
      <Img src={assetUrl(pictures[shown].url)} alt={altFor(pictures[shown], shown)} ratio={1} sizes="(min-width: 768px) 50vw, 100vw" priority className={s.galleryMain} />
      {pictures.length > 1 && (
        <ul className={s.thumbs} aria-label="Photos of this fabric">
          {pictures.map((p, i) => (
            <li key={p.url}>
              <button type="button" className={clsx(s.thumb, i === shown && s.thumbOn)} aria-pressed={i === shown} aria-label={`Show ${altFor(p, i)}`} onClick={() => setShown(i)}>
                <img src={assetUrl(imageUrl(p.url, { w: 144, h: 144 }))} alt="" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Glide down to the styles (a jump for people who prefer less motion) and move focus there. */
function goToStyles(e) {
  e.preventDefault();
  const heading = document.getElementById('fabric-styles');
  if (!heading) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  heading.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  heading.focus({ preventScroll: true });
}

export default function FabricPage() {
  const { slug } = useParams();
  const { data: f, isLoading, isError, error } = useQuery(fabricQuery(slug));

  if (isLoading) {
    return (
      <div className={s.page}>
        <div className={s.detail}>
          <Skeleton height={360} radius={12} />
          <Skeleton lines={5} />
        </div>
      </div>
    );
  }
  if (isError) {
    return (
      <div className={s.page}>
        <EmptyState title="We couldn't find that fabric" description={error.message} action={<Button to="/fabrics">Back to the library</Button>} />
      </div>
    );
  }

  const ownStyle = `/fabrics/${f.slug}/your-style`;

  return (
    <>
      <Seo title={f.name} description={f.description?.slice(0, 155)} />
      <div className={s.page}>
        <nav aria-label="Breadcrumb" className={s.crumbs}>
          <PrefetchLink to="/fabrics">Fabric library</PrefetchLink>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">{f.name}</span>
        </nav>
        <div className={s.detail}>
          <FabricGallery key={f.slug} fabric={f} />
          <div className={s.detailInfo}>
            <p className={s.eyebrow}>{f.material}</p>
            <h1 className={s.detailName}>{f.name}</h1>
            <p className={s.detailPrice}>{formatNaira(f.pricePerYard)} per yard</p>
            {f.description && <p className={s.lead}>{f.description}</p>}
            <dl className={s.specs}>
              {f.colourFamily && (
                <div>
                  <dt>Colour</dt>
                  <dd>{f.colourFamily}</dd>
                </div>
              )}
              {f.pattern && (
                <div>
                  <dt>Pattern</dt>
                  <dd>{f.pattern}</dd>
                </div>
              )}
              {f.weight && (
                <div>
                  <dt>Weight</dt>
                  <dd>{f.weight}</dd>
                </div>
              )}
              {f.origin && (
                <div>
                  <dt>Origin</dt>
                  <dd>{f.origin}</dd>
                </div>
              )}
              <div>
                <dt>Availability</dt>
                <dd>{f.inStock ? 'In the workshop now' : 'Made to order · adds about a week'}</dd>
              </div>
            </dl>
            {/* The next step: pick what to have made in it, or come and see it first. */}
            <div className={s.actions}>
              {f.styles?.length > 0 ? (
                <>
                  <Button href="#fabric-styles" size="lg" iconRight={<ArrowDown size={16} />} onClick={goToStyles}>
                    Choose a style in this fabric
                  </Button>
                  <Button to="/book" variant="secondary" size="lg" iconLeft={<CalendarDays size={16} />}>
                    See it at a fitting
                  </Button>
                </>
              ) : (
                <>
                  <Button to={ownStyle} size="lg" iconLeft={<Camera size={16} />}>
                    Have your own design made
                  </Button>
                  <Button to="/book" variant="secondary" size="lg" iconLeft={<CalendarDays size={16} />}>
                    Book a fitting to see it
                  </Button>
                </>
              )}
            </div>
            {f.styles?.length > 0 && (
              <PrefetchLink to={ownStyle} className={s.ownLink}>
                <Camera size={16} aria-hidden="true" /> Or send us a photo of your own design to sew in it
              </PrefetchLink>
            )}
            <p className={s.note}>Colours vary a little from screen to screen. Ask for a free swatch at your fitting.</p>
          </div>
        </div>

        {f.styles?.length > 0 && (
          <section className={s.styles} aria-labelledby="fabric-styles">
            <h2 id="fabric-styles" className={s.sectionTitle} tabIndex={-1}>
              Styles you can have in {f.name}
            </h2>
            <p className={s.sectionLead}>Pick one and it opens with {f.name} already chosen, ready to customise.</p>
            <div className={s.styleGrid}>
              {f.styles.map((st) => (
                <StyleCard key={st.id} style={st} fabricId={f._id} />
              ))}
              {/* Nothing here quite right? Their own design, in this cloth. */}
              <PrefetchLink to={ownStyle} className={s.ownCard}>
                <span className={s.ownArt}>
                  <FabricSwatch fabric={f} size="100%" className={s.ownSwatch} />
                  <span className={s.ownBadge}>
                    <Camera size={22} aria-hidden="true" />
                  </span>
                </span>
                <span className={s.ownBody}>
                  <span className={s.ownEyebrow}>Your own style</span>
                  <span className={s.ownTitle}>Have your own design made in {f.name}</span>
                  <span className={s.ownText}>
                    Send a photo, we send the price <ArrowRight size={14} aria-hidden="true" />
                  </span>
                </span>
              </PrefetchLink>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
