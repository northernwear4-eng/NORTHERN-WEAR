import clsx from 'clsx';
import { Minus, Plus, Ruler, Sparkles, Trash2 } from 'lucide-react';
import { formatNaira } from '@/lib/format';
import { assetUrl } from '@/lib/api';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Img } from '@/components/ui/Img';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import s from './commerce.module.scss';

export function QtyStepper({ value, onChange, min = 1, max = 20, label = 'Quantity', disabled }) {
  return (
    <div className={s.qty} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label="One fewer">
        <Minus size={14} />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="One more">
        <Plus size={14} />
      </button>
    </div>
  );
}

/**
 * One garment in the bag. `compact` for the drawer and checkout summary;
 * pass onQty/onRemove to make it editable.
 */
export function CartLine({ item, onQty, onRemove, compact, highlight, children }) {
  const img = item.tryOnImageUrl ? assetUrl(item.tryOnImageUrl) : item.style?.image?.url;
  const unavailable = item.available === false;
  return (
    <li className={clsx(s.line, compact && s.lineCompact, highlight && s.lineNew, unavailable && s.lineGone)}>
      <div className={s.lineImg}>
        <Img src={img} alt="" ratio={4 / 5} sizes="96px" />
        {item.tryOnImageUrl && (
          <span className={s.tryTag} title="Your try-on">
            <Sparkles size={11} aria-hidden="true" /> You
          </span>
        )}
      </div>
      <div className={s.lineBody}>
        <div className={s.lineTop}>
          <div>
            {item.style ? (
              <PrefetchLink to={`/styles/${item.style.slug}`} className={s.lineName}>
                {item.style.name}
              </PrefetchLink>
            ) : (
              <span className={s.lineName}>No longer available</span>
            )}
            {item.fabric && (
              <p className={s.lineFabric}>
                <FabricSwatch fabric={item.fabric} size={14} /> {item.fabric.name}
              </p>
            )}
          </div>
          <p className={s.linePrice}>{formatNaira(item.unitPrice * item.qty)}</p>
        </div>
        {!compact && item.selectionLabels?.length > 0 && <p className={s.lineOpts}>{item.selectionLabels.join(' · ')}</p>}
        {item.monogram && <p className={s.lineOpts}>Monogram “{item.monogram}”</p>}
        {item.priceChanged && (
          <p className={s.lineNote} role="status">
            Price updated from {formatNaira(item.priceChanged.from)} to {formatNaira(item.priceChanged.to)}.
          </p>
        )}
        {unavailable && <p className={s.lineNote}>This style has been retired. Remove it to check out.</p>}
        {item.measurementProfile && !compact && (
          <p className={s.lineOpts}>
            <Ruler size={13} aria-hidden="true" /> {item.measurementProfile.label}
          </p>
        )}
        {(onQty || onRemove) && (
          <div className={s.lineActions}>
            {onQty && !unavailable ? <QtyStepper value={item.qty} onChange={(qty) => onQty(item, qty)} label={`Quantity of ${item.style?.name}`} /> : <span className={s.lineQty}>Qty {item.qty}</span>}
            {onRemove && (
              <button type="button" className={s.remove} onClick={() => onRemove(item)}>
                <Trash2 size={14} aria-hidden="true" /> Remove
              </button>
            )}
          </div>
        )}
        {!onQty && compact && item.qty > 1 && <span className={s.lineQty}>× {item.qty}</span>}
        {children}
      </div>
    </li>
  );
}
