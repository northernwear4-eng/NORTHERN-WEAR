import { memo } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, Sparkles } from 'lucide-react';
import { STYLE_CATEGORY_LABELS } from '@northwear/shared/constants';
import { catalogueApi, qk } from '@/lib/endpoints';
import { preloadRoute } from '@/lib/routeRegistry';
import { formatNaira } from '@/lib/format';
import { useTryOn } from '@/stores/tryOnStore';
import { preloadStudio } from '@/components/tryon/TryOnSheet';
import { Img } from '@/components/ui/Img';
import { WishlistButton } from '@/components/commerce/WishlistButton';
import s from './StyleCard.module.scss';

/**
 * Catalogue card. Hover shows the second photo and warms the style page
 * (code + data), so the click feels instant; the photo morphs into the
 * detail page's hero with a view transition where the browser supports it.
 * Pass `fabricId` (from a fabric's page) to open the style, and its try-on, with
 * that fabric already chosen.
 */
export const StyleCard = memo(function StyleCard({ style, onQuickView, priority, fabricId, sizes = '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw' }) {
  const queryClient = useQueryClient();
  const path = `/styles/${style.slug}`;
  const to = fabricId ? `${path}?fabric=${fabricId}` : path;
  const warm = () => {
    preloadRoute(path);
    queryClient.prefetchQuery({ queryKey: qk.style(style.slug), queryFn: () => catalogueApi.style(style.slug), staleTime: 5 * 60_000 });
  };
  const [first, second] = style.images || [];

  return (
    <article className={s.card} onMouseEnter={warm} onFocus={warm} onTouchStart={warm}>
      <Link to={to} viewTransition className={s.link}>
        <div className={s.media} style={{ viewTransitionName: `style-${style.slug}` }}>
          {/* The name is right below; the photo needs no second description inside the link. */}
          <Img src={first?.url} alt="" ratio={4 / 5} sizes={sizes} priority={priority} className={s.primary} />
          {second && <Img src={second.url} alt="" ratio={4 / 5} sizes={sizes} className={s.secondary} />}
          {style.featured && <span className={s.flag}>Signature</span>}
        </div>
        <div className={s.body}>
          <p className={s.cat}>{STYLE_CATEGORY_LABELS[style.category]}</p>
          <h3 className={s.name}>{style.name}</h3>
          <p className={s.price}>
            From {formatNaira(style.basePrice)}
            <span className={s.days}> · {style.turnaroundDays} days</span>
          </p>
        </div>
      </Link>
      <div className={s.overlay}>
        {onQuickView && (
          <button type="button" className={s.iconBtn} aria-label={`Quick view: ${style.name}`} onClick={() => onQuickView(style)}>
            <Eye size={17} />
          </button>
        )}
        {style.tryOnEnabled && (
          <button
            type="button"
            className={s.tryBtn}
            onMouseEnter={preloadStudio}
            onFocus={preloadStudio}
            onClick={() => useTryOn.getState().openStudio({ styleSlug: style.slug, fabricId })}
            aria-label={`Try it on: ${style.name}`}
          >
            <Sparkles size={15} aria-hidden="true" /> <span>Try it on</span>
          </button>
        )}
        <WishlistButton styleId={style.id} styleName={style.name} className={s.heart} />
      </div>
    </article>
  );
});

export function StyleCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <div className={`${s.media} ${s.skeletonMedia}`} />
      <div className={s.body}>
        <span className={s.skelLine} style={{ width: '35%' }} />
        <span className={s.skelLine} style={{ width: '80%', height: 18 }} />
        <span className={s.skelLine} style={{ width: '45%' }} />
      </div>
    </div>
  );
}
