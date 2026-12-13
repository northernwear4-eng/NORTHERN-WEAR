/**
 * Prices cart lines from the live catalogue. The client's numbers are never
 * trusted: every checkout reprices from the database.
 */
import { computeStylePrice, sanitizeSelections, defaultSelections, selectionLabels, sewingFor, DEFAULT_DELIVERY } from '@northwear/shared/pricing';
import { Style, Fabric } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';
import { getSetting } from '../settings.js';

export const STYLE_FIELDS = 'name slug images basePrice sewingPrice optionGroups allowedFabrics defaultFabric turnaroundDays published category customFor';
export const FABRIC_FIELDS = 'name slug hex pattern swatch images material published';

export async function orderSettings() {
  const [depositPct, delivery] = await Promise.all([getSetting('orders.depositPct', 50), getSetting('orders.delivery', DEFAULT_DELIVERY)]);
  return { depositPct: Number(depositPct) || 50, deliveryRules: { ...DEFAULT_DELIVERY, ...delivery } };
}

/** Loads styles and fabrics for a set of lines in two queries. */
export async function loadCatalogue(lines) {
  const styleIds = [...new Set(lines.map((l) => String(l.style?._id || l.style)))];
  const fabricIds = [...new Set(lines.map((l) => l.fabric && String(l.fabric?._id || l.fabric)).filter(Boolean))];
  const [styles, fabrics] = await Promise.all([
    Style.find({ _id: { $in: styleIds } }, STYLE_FIELDS).lean(),
    Fabric.find({ _id: { $in: fabricIds } }, FABRIC_FIELDS).lean(),
  ]);
  return { styles: new Map(styles.map((s) => [String(s._id), s])), fabrics: new Map(fabrics.map((f) => [String(f._id), f])) };
}

/**
 * Can this person buy this style? Published styles are open to everyone; a style made from
 * a customer's own design (customFor) only to that customer.
 */
export const styleOpenTo = (style, userId) =>
  !!style && (!!style.published || (!!style.customFor && !!userId && String(style.customFor) === String(userId)));

/**
 * Validates and prices one configured garment. Returns the clean line or
 * throws a field error the configurator can show.
 */
export function priceLine({ style, fabric, selections, monogram, ownFabric, userId }) {
  if (!styleOpenTo(style, userId)) throw AppError.badRequest('This style is no longer available.', { style: 'No longer available' });
  if (ownFabric && style.customFor) throw AppError.badRequest('Your own style is priced in the fabric you chose.', { ownFabric: 'Not for your own style' });
  if (ownFabric) {
    // The cloth is theirs, so the price is the making alone (plus any options).
    if (!sewingFor(style))
      throw AppError.badRequest('We can only make this style in one of our fabrics. Talk to us if you have cloth in mind.', { ownFabric: 'Not offered for this style' });
    const clean = { ...defaultSelections(style), ...sanitizeSelections(style, selections) };
    const own = { description: ownFabric.description, yards: ownFabric.yards || undefined, handover: ownFabric.handover || 'dropoff' };
    return { style: style._id, fabric: null, ownFabric: own, selections: clean, monogram: monogram || undefined, unitPrice: computeStylePrice(style, clean, { ownFabric: true }) };
  }
  const allowed = (style.allowedFabrics || []).map(String);
  const fabricId = fabric ? String(fabric._id || fabric) : style.defaultFabric ? String(style.defaultFabric) : null;
  if (fabricId && allowed.length && !allowed.includes(fabricId))
    throw AppError.badRequest('That fabric isn’t available for this style.', { fabric: 'Choose one of the fabrics shown' });
  const clean = { ...defaultSelections(style), ...sanitizeSelections(style, selections) };
  return { style: style._id, fabric: fabricId, ownFabric: undefined, selections: clean, monogram: monogram || undefined, unitPrice: computeStylePrice(style, clean) };
}

export const lineLabels = (style, selections) => selectionLabels(style, selections);
