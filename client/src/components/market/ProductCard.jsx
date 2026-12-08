import { memo } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { marketApi, qk } from '@/lib/endpoints';
import { preloadRoute } from '@/lib/routeRegistry';
import { formatNaira } from '@/lib/format';
import { cardFlag, priceText } from '@/lib/market';
import { Img } from '@/components/ui/Img';
import s from './ProductCard.module.scss';

/** Warms a product page's code and data, so the tap feels instant. */
export function useWarmProduct() {
  const queryClient = useQueryClient();
  return (slug) => {
    preloadRoute(`/market/${slug}`);
    queryClient.prefetchQuery({
      queryKey: qk.marketProduct(slug),
      queryFn: () => marketApi.product(slug),
      staleTime: 5 * 60_000,
    });
  };
}

/** A Market product in a grid: tall photo (second photo on hover), name, price per unit, one flag. */
export const ProductCard = memo(function ProductCard({
  product: p,
  priority,
  sizes = '(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw',
}) {
  const warm = useWarmProduct();
  const flag = cardFlag(p);
  return (
    <article
      className={clsx(s.card, !p.inStock && s.out)}
      onMouseEnter={() => warm(p.slug)}
      onFocus={() => warm(p.slug)}
      onTouchStart={() => warm(p.slug)}
    >
      <Link to={`/market/${p.slug}`} className={s.link}>
        <div className={s.media}>
          <Img
            src={p.image?.url}
            alt=""
            ratio={3 / 4}
            sizes={sizes}
            priority={priority}
            className={s.primary}
          />
          {p.hoverImage && (
            <Img
              src={p.hoverImage.url}
              alt=""
              ratio={3 / 4}
              sizes={sizes}
              className={s.secondary}
            />
          )}
          {flag && <span className={clsx(s.flag, s[`flag_${flag.tone}`])}>{flag.label}</span>}
        </div>
        <div className={s.body}>
          {p.category && <p className={s.cat}>{p.category.name}</p>}
          <h3 className={s.name}>{p.name}</h3>
          <p className={s.price}>
            <span>{priceText(p)}</span>
            {p.compareAtPrice && (
              <s className={s.was}>
                <span className="visually-hidden">was </span>
                {formatNaira(p.compareAtPrice)}
              </s>
            )}
          </p>
          {p.unit === 'yard' && (
            <p className={s.min}>
              {p.minQty > 1 ? `From ${p.minQty} yards` : 'By the yard'} · we can sew it
            </p>
          )}
        </div>
      </Link>
    </article>
  );
});

export function ProductCardSkeleton() {
  return (
    <div className={s.card} aria-hidden="true">
      <div className={clsx(s.media, s.skeleton)} />
      <div className={s.body}>
        <span className={s.skelLine} style={{ width: '35%' }} />
        <span className={s.skelLine} style={{ width: '80%', height: 18 }} />
        <span className={s.skelLine} style={{ width: '45%' }} />
      </div>
    </div>
  );
}
