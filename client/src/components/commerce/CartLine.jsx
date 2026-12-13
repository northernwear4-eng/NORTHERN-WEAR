import clsx from 'clsx';
import { Minus, Plus, Ruler, Scissors, Sparkles, Store, Trash2 } from 'lucide-react';
import { PRODUCT_MAX_QTY, unitLabel } from '@northwear/shared/constants';
import { lineTotalOf } from '@northwear/shared/pricing';
import { formatNaira } from '@/lib/format';
import { assetUrl } from '@/lib/api';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Img } from '@/components/ui/Img';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import s from './commerce.module.scss';

/** − 3 + stepper. `unit` adds a word after the number ("6 yards") for Market goods. */
export function QtyStepper({
  value,
  onChange,
  min = 1,
  max = 20,
  label = 'Quantity',
  unit,
  disabled,
}) {
  return (
    <div className={s.qty} role="group" aria-label={label}>
      <button
        type="button"
        onClick={() => onChange(value - 1)}
        disabled={disabled || value <= min}
        aria-label="One fewer"
      >
        <Minus size={14} />
      </button>
      <output aria-live="polite">
        {value}
        {unit && <span className={s.qtyUnit}> {unitLabel(unit, value)}</span>}
      </output>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        disabled={disabled || value >= max}
        aria-label="One more"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

/** Shared edit row: stepper (or a plain quantity) and Remove. */
function LineActions({ item, onQty, onRemove, stepper }) {
  if (!onQty && !onRemove) return null;
  return (
    <div className={s.lineActions}>
      {onQty && item.available !== false ? (
        stepper
      ) : (
        <span className={s.lineQty}>Qty {item.qty}</span>
      )}
      {onRemove && (
        <button type="button" className={s.remove} onClick={() => onRemove(item)}>
          <Trash2 size={14} aria-hidden="true" /> Remove
        </button>
      )}
    </div>
  );
}

function PriceNote({ item }) {
  if (!item.priceChanged) return null;
  return (
    <p className={s.lineNote} role="status">
      Price updated from {formatNaira(item.priceChanged.from)} to{' '}
      {formatNaira(item.priceChanged.to)}.
    </p>
  );
}

/**
 * A Market product in the bag: ready to wear, cloth by the yard, a cap. The quantity respects
 * the product's minimum and what's left on the shelf. Cloth can carry a sewing part ("sew it for
 * me"): then it's workshop work, priced cloth + sewing, and checkout asks for measurements.
 */
function ProductLine({ item, onQty, onRemove, compact, highlight, children }) {
  const p = item.product;
  const unavailable = item.available === false;
  const perUnit = p?.unit && p.unit !== 'piece';
  // Let people lower an over-stocked line back to what's left, but never step above it.
  const max = Math.max(item.qty, Math.min(PRODUCT_MAX_QTY, item.left ?? PRODUCT_MAX_QTY));
  const sewing = item.sewing;
  return (
    <li
      className={clsx(
        s.line,
        compact && s.lineCompact,
        highlight && s.lineNew,
        unavailable && s.lineGone
      )}
    >
      <div className={s.lineImg}>
        <Img src={p?.image?.url} alt="" ratio={4 / 5} sizes="96px" />
        <span className={s.tryTag} title="From the Market">
          <Store size={11} aria-hidden="true" /> {sewing ? 'Sewn' : 'Market'}
        </span>
      </div>
      <div className={s.lineBody}>
        <div className={s.lineTop}>
          <div>
            {p ? (
              <PrefetchLink to={`/market/${p.slug}`} className={s.lineName}>
                {p.name}
              </PrefetchLink>
            ) : (
              <span className={s.lineName}>No longer available</span>
            )}
            {(item.variant || perUnit) && (
              <p className={s.lineFabric}>
                {[
                  item.variant && `${item.variantLabel || 'Option'}: ${item.variant.label}`,
                  perUnit && `${formatNaira(item.unitPrice)} per ${unitLabel(p.unit)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
          <p className={s.linePrice}>{formatNaira(item.lineTotal ?? lineTotalOf(item))}</p>
        </div>
        {sewing && (
          <p className={s.lineSewing}>
            <Scissors size={13} aria-hidden="true" />
            <span>
              Sewn into {sewing.style?.name ? <strong>{sewing.style.name}</strong> : 'your style'}
              {' · '}
              {formatNaira(sewing.price)} sewing
              {!compact && sewing.notes && <span className={s.lineSewNote}>“{sewing.notes}”</span>}
            </span>
          </p>
        )}
        <PriceNote item={item} />
        {sewing?.priceChanged && (
          <p className={s.lineNote} role="status">
            Sewing charge updated from {formatNaira(sewing.priceChanged.from)} to{' '}
            {formatNaira(sewing.priceChanged.to)}.
          </p>
        )}
        {unavailable ? (
          <p className={s.lineNote} role="status">
            {item.problem || 'This item is no longer in the Market.'}{' '}
            {onRemove
              ? item.left > 0
                ? 'Lower the quantity or remove it to check out.'
                : 'Remove it to check out.'
              : ''}
          </p>
        ) : (
          item.left != null &&
          !compact && (
            <p className={s.lineNote}>
              Only {item.left} {unitLabel(p.unit, item.left)} left.
            </p>
          )
        )}
        <LineActions
          item={unavailable && item.left > 0 ? { ...item, available: true } : item}
          onQty={onQty}
          onRemove={onRemove}
          stepper={
            onQty && (
              <QtyStepper
                value={item.qty}
                onChange={(qty) => onQty(item, qty)}
                min={p?.minQty || 1}
                max={max}
                unit={p?.unit === 'piece' ? undefined : p?.unit}
                label={`Quantity of ${p?.name}`}
              />
            )
          }
        />
        {!onQty && compact && item.qty > 1 && (
          <span className={s.lineQty}>
            × {item.qty}
            {perUnit ? ` ${unitLabel(p.unit, item.qty)}` : ''}
          </span>
        )}
        {children}
      </div>
    </li>
  );
}

/**
 * One line in the bag: a tailored garment or a Market product. `compact` for the drawer
 * and checkout summary; pass onQty/onRemove to make it editable.
 */
export function CartLine(props) {
  if (props.item.kind === 'product') return <ProductLine {...props} />;
  const { item, onQty, onRemove, compact, highlight, children } = props;
  const img = item.tryOnImageUrl ? assetUrl(item.tryOnImageUrl) : item.style?.image?.url;
  const unavailable = item.available === false;
  return (
    <li
      className={clsx(
        s.line,
        compact && s.lineCompact,
        highlight && s.lineNew,
        unavailable && s.lineGone
      )}
    >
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
              // A customer's own design has no public page: it lives in their account.
              <PrefetchLink to={item.style.custom ? '/account/your-styles' : `/styles/${item.style.slug}`} className={s.lineName}>
                {item.style.name}
              </PrefetchLink>
            ) : (
              <span className={s.lineName}>No longer available</span>
            )}
            {item.ownFabric ? (
              <p className={s.lineFabric}>
                <Scissors size={13} aria-hidden="true" /> Your own fabric
                {item.ownFabric.yards ? ` · ${item.ownFabric.yards} yards` : ''}
              </p>
            ) : (
              item.fabric && (
                <p className={s.lineFabric}>
                  <FabricSwatch fabric={item.fabric} size={14} /> {item.fabric.name}
                </p>
              )
            )}
          </div>
          <p className={s.linePrice}>{formatNaira(item.unitPrice * item.qty)}</p>
        </div>
        {!compact && item.selectionLabels?.length > 0 && (
          <p className={s.lineOpts}>{item.selectionLabels.join(' · ')}</p>
        )}
        {item.monogram && <p className={s.lineOpts}>Monogram “{item.monogram}”</p>}
        <PriceNote item={item} />
        {!compact && item.ownFabric && <p className={s.lineOpts}>“{item.ownFabric.description}”</p>}
        {unavailable && (
          <p className={s.lineNote}>
            {item.style && item.ownFabric
              ? 'We no longer make this style from customers’ fabric. Remove it, or customise it again in one of ours.'
              : 'This style has been retired. Remove it to check out.'}
          </p>
        )}
        {item.measurementProfile && !compact && (
          <p className={s.lineOpts}>
            <Ruler size={13} aria-hidden="true" /> {item.measurementProfile.label}
          </p>
        )}
        <LineActions
          item={item}
          onQty={onQty}
          onRemove={onRemove}
          stepper={
            onQty && (
              <QtyStepper
                value={item.qty}
                onChange={(qty) => onQty(item, qty)}
                label={`Quantity of ${item.style?.name}`}
              />
            )
          }
        />
        {!onQty && compact && item.qty > 1 && <span className={s.lineQty}>× {item.qty}</span>}
        {children}
      </div>
    </li>
  );
}
