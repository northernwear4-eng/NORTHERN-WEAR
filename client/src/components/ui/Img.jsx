import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { imageUrl, placeholderUrl, srcSet } from '@/lib/media';
import s from './Img.module.scss';

/**
 * Responsive, lazy image with a blur-up placeholder and a graceful fallback.
 *   ratio: width / height (e.g. 4/5) reserves space so nothing jumps.
 *   priority: for above-the-fold images (eager + high fetch priority). These paint as
 *             they arrive instead of fading in once React sees them load, so a
 *             prerendered page shows its hero before any JavaScript has run.
 */
export function Img({ src, alt = '', ratio, sizes = '100vw', priority = false, focus, position = 'center', className, imgClassName, fill, ...rest }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const ref = useRef(null);

  // Cached images can finish before React attaches onLoad.
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0) setLoaded(true);
  }, [src]);

  const ph = placeholderUrl(src, ratio);

  return (
    <span
      className={clsx(s.frame, fill && s.fill, priority && s.eager, loaded && s.loaded, className)}
      style={{ aspectRatio: !fill && ratio ? String(ratio) : undefined, backgroundImage: ph && !failed ? `url("${ph}")` : undefined }}
    >
      {!failed && src ? (
        <img
          ref={ref}
          src={imageUrl(src, { w: 1280, h: ratio ? Math.round(1280 / ratio) : undefined, focus })}
          srcSet={srcSet(src, { ratio, focus })}
          sizes={sizes}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          // React 18 passes the lowercase attribute through; camelCase arrives in React 19.
          // eslint-disable-next-line react/no-unknown-property
          fetchpriority={priority ? 'high' : undefined}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={clsx(s.img, imgClassName)}
          style={{ objectPosition: position }}
          {...rest}
        />
      ) : (
        <span className={s.fallback} role={alt ? 'img' : undefined} aria-label={alt || undefined} />
      )}
    </span>
  );
}
