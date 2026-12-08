/** How Market prices and stock read on cards, product pages and the admin list. */
import { unitLabel } from '@northwear/shared/constants';
import { formatNaira } from './format';

/** "₦38,000", "From ₦38,000", "₦15,000 / yard". */
export function priceText(p, { from = p.priceVaries } = {}) {
  const per = p.unit && p.unit !== 'piece' ? ` / ${unitLabel(p.unit)}` : '';
  return `${from ? 'From ' : ''}${formatNaira(p.price)}${per}`;
}

/** The one flag a product card wears, most useful first. */
export function cardFlag(p) {
  if (!p.inStock) return { label: 'Sold out', tone: 'out' };
  if (p.left) return { label: `Only ${p.left} left`, tone: 'low' };
  if (p.compareAtPrice) return { label: 'Reduced', tone: 'sale' };
  if (p.featured) return { label: 'Staff pick', tone: 'pick' };
  return null;
}

/** "In stock", "Only 3 yards left", "Sold out", for a product or one of its options. */
export function stockText(item, unit) {
  if (!item) return '';
  if (!item.inStock) return 'Sold out';
  if (item.left) return `Only ${item.left} ${unitLabel(unit, item.left)} left`;
  return 'In stock';
}

/** Roughly how much cloth common garments take, for anything sold by the yard. */
export const YARDAGE_GUIDE = [
  { garment: 'Kaftan and trousers', yards: '4–5 yards' },
  { garment: 'Senator', yards: '4–5 yards' },
  { garment: 'Babban riga, three pieces', yards: '9–12 yards' },
  { garment: 'Buba and wrapper', yards: '5–6 yards' },
  { garment: 'Fitted gown', yards: '4–5 yards' },
  { garment: 'Child’s kaftan', yards: '2–3 yards' },
];
