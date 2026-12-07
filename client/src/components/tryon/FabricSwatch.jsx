import clsx from 'clsx';
import s from './FabricSwatch.module.scss';

/**
 * A fabric chip drawn in CSS: colour from `hex`, weave/texture from `pattern`.
 * Uses the swatch photo when there is one.
 */
export function FabricSwatch({ fabric, size = 40, selected, className, as: Tag = 'span', ...rest }) {
  const photo = fabric?.swatch?.url || null;
  const pattern = (fabric?.pattern || 'plain').replace(/\s+/g, '-');
  return (
    <Tag
      className={clsx(s.swatch, s[pattern], selected && s.selected, className)}
      style={{ '--sw': fabric?.hex || '#d9d2c3', '--size': typeof size === 'number' ? `${size}px` : size, backgroundImage: photo ? `url("${photo}")` : undefined }}
      {...rest}
    />
  );
}
