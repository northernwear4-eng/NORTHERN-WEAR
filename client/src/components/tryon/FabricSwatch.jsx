import clsx from 'clsx';
import { assetUrl } from '@/lib/api';
import { imageUrl } from '@/lib/media';
import s from './FabricSwatch.module.scss';

/**
 * The close-up uploaded as the fabric's picture, or null. The server sends `swatch`
 * either as an image object or, on cart lines, as a bare URL; both are handled.
 */
export function swatchPhoto(fabric) {
  return (typeof fabric?.swatch === 'string' ? fabric.swatch : fabric?.swatch?.url) || null;
}

/**
 * What a swatch chip shows: the close-up, or failing that the fabric's first photo.
 * Null for drawn-only fabrics. (The design sketch uses the close-up alone: a photo of
 * a whole roll can't be tiled across a garment.)
 */
export function fabricPhoto(fabric) {
  return swatchPhoto(fabric) || fabric?.images?.[0]?.url || null;
}

/**
 * A fabric chip. With a picture it shows the real cloth, cropped square and sized for
 * the chip (twice over for sharp screens). Without one it is drawn in CSS: colour from
 * `hex`, weave from `pattern`.
 */
export function FabricSwatch({ fabric, size = 40, selected, className, as: Tag = 'span', ...rest }) {
  const photo = fabricPhoto(fabric);
  const pattern = (fabric?.pattern || 'plain').replace(/\s+/g, '-');
  const px = typeof size === 'number' ? Math.min(size * 2, 800) : 800;
  return (
    <Tag
      className={clsx(s.swatch, photo ? s.photo : s[pattern], selected && s.selected, className)}
      style={{
        '--sw': fabric?.hex || '#d9d2c3',
        '--size': typeof size === 'number' ? `${size}px` : size,
        backgroundImage: photo ? `url("${assetUrl(imageUrl(photo, { w: px, h: px }))}")` : undefined,
      }}
      {...rest}
    />
  );
}
