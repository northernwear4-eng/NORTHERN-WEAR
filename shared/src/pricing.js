/**
 * Garment price = style base price + the price deltas of the chosen options.
 * Shared so the configurator preview and the server's cart/order totals agree.
 *   selections: { groupKey: optionKey | optionKey[] }
 * With { ownFabric: true } the customer brings the cloth, so the base is the making
 * charge alone (see sewingFor); the options cost the same either way.
 */
export function computeStylePrice(style, selections = {}, { ownFabric = false } = {}) {
  let total = ownFabric ? sewingFor(style)?.price || 0 : Number(style?.basePrice) || 0;
  for (const group of style?.optionGroups || []) {
    const chosen = selections[group.key];
    const keys = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
    for (const key of keys) {
      const opt = group.options.find((o) => o.key === key);
      if (opt) total += Number(opt.priceDelta) || 0;
    }
  }
  return total;
}

/** Keeps only selections that exist on the style (drops stale or tampered keys). */
export function sanitizeSelections(style, selections = {}) {
  const out = {};
  for (const group of style?.optionGroups || []) {
    const chosen = selections?.[group.key];
    const valid = new Set(group.options.map((o) => o.key));
    if (group.type === 'multi') {
      const arr = (Array.isArray(chosen) ? chosen : []).filter((k) => valid.has(k));
      if (arr.length) out[group.key] = [...new Set(arr)];
    } else if (typeof chosen === 'string' && valid.has(chosen)) {
      out[group.key] = chosen;
    }
  }
  return out;
}

/** The default selections: first option of every required single-choice group. */
export function defaultSelections(style) {
  const out = {};
  for (const g of style?.optionGroups || []) if (g.type !== 'multi' && g.required !== false && g.options[0]) out[g.key] = g.options[0].key;
  return out;
}

/** Default delivery pricing; admins override it with the `orders.delivery` setting. */
export const DEFAULT_DELIVERY = { homeState: 'Kano', local: 2500, nationwide: 6500, freeOver: 350000 };

export function deliveryFeeFor(delivery, subtotal, rules = DEFAULT_DELIVERY) {
  if (!delivery || delivery.method !== 'delivery') return 0;
  if (rules.freeOver && subtotal >= rules.freeOver) return 0;
  const state = delivery.address?.state;
  return state && state === rules.homeState ? rules.local : rules.nationwide;
}

/**
 * Order totals, shared so the checkout summary and the server agree to the naira.
 * The deposit is rounded up to the nearest ₦100.
 */
export function computeOrderTotals({ items = [], delivery, paymentPlan = 'full', depositPct = 50, deliveryRules = DEFAULT_DELIVERY }) {
  const subtotal = items.reduce((n, i) => n + lineTotalOf(i), 0);
  const deliveryFee = deliveryFeeFor(delivery, subtotal, deliveryRules);
  const discount = 0;
  const total = subtotal + deliveryFee - discount;
  // Only made-to-measure work can be paid by deposit: market goods (cloth included, even cloth we then sew) leave
  // the shelf, so they're paid in full now, and the deposit is taken on the rest (tailoring, sewing and delivery).
  // With no market goods this is the plain deposit.
  const marketSubtotal = items.reduce((n, i) => n + clothTotalOf(i), 0);
  const canDeposit = paymentPlan === 'deposit' && marketSubtotal < subtotal;
  const dueNow = canDeposit ? Math.min(total, marketSubtotal + Math.ceil(((total - marketSubtotal) * depositPct) / 100 / 100) * 100) : total;
  return { subtotal, deliveryFee, discount, total, dueNow, balance: total - dueNow, marketSubtotal };
}

/**
 * Work for the workshop: a made-to-measure line from the configurator, or Market cloth the customer
 * asked us to sew. Both need measurements and go through the cutting table. Plain Market goods don't.
 */
export const isTailored = (item) => (item?.kind || 'tailored') !== 'product' || !!item?.sewing;

/** What a line costs: the goods, plus the sewing charge when Market cloth is being made up. */
export const lineTotalOf = (i) => (Number(i.unitPrice) || 0) * (Number(i.qty) || 1) + (Number(i.sewing?.price) || 0);

/** The Market goods in a line (paid in full, never by deposit). */
export const clothTotalOf = (i) => ((i?.kind || 'tailored') === 'product' ? (Number(i.unitPrice) || 0) * (Number(i.qty) || 1) : 0);

/**
 * Sewing charges when the cloth comes from our Market: the making only, by garment type, and roughly how
 * many yards each takes. A style can set its own charge (Style.sewingPrice). Types not listed here, like
 * suits, need cloth chosen with the tailor, so they're only offered when a style sets a charge.
 */
export const SEWING_RATES = {
  kaftan: { price: 20000, yards: [4, 5] },
  senator: { price: 28000, yards: [4, 5] },
  babban_riga: { price: 75000, yards: [9, 12] },
  agbada: { price: 60000, yards: [9, 12] },
  shirt: { price: 12000, yards: [2, 3] },
  trouser: { price: 12000, yards: [2, 2] },
  abaya: { price: 35000, yards: [4, 5] },
  gown: { price: 30000, yards: [4, 5] },
  bridal: { price: 150000, yards: [8, 10] },
  kids: { price: 12000, yards: [2, 3] },
};

/** The sewing offer for a style ({ price, yards: [min, max] | null }), or null if we don't sew it from Market cloth. */
export function sewingFor(style) {
  const rate = SEWING_RATES[style?.category];
  const price = style?.sewingPrice > 0 ? style.sewingPrice : rate?.price;
  return price ? { price, yards: rate?.yards || null } : null;
}

/** Can this bag be paid by deposit? Only if something in it is being made for the customer. */
export const depositAllowed = (items = []) => items.some((i) => isTailored(i));

/** Human labels for a set of selections, e.g. ["Collar: Mandarin", "Cuffs: French"]. */
export function selectionLabels(style, selections = {}) {
  const out = [];
  for (const group of style?.optionGroups || []) {
    const chosen = selections[group.key];
    const keys = Array.isArray(chosen) ? chosen : chosen ? [chosen] : [];
    const labels = keys.map((k) => group.options.find((o) => o.key === k)?.label).filter(Boolean);
    if (labels.length) out.push(`${group.label}: ${labels.join(', ')}`);
  }
  return out;
}

/**
 * A rough price for "your own style" before the workshop quotes: our making charge for
 * that kind of garment plus the cloth it usually takes, at the fabric's price per yard.
 * Returns { low, high } in naira, or null for garments we always price by hand (suits, caps).
 */
export function customStyleEstimate(category, pricePerYard) {
  const rate = SEWING_RATES[category];
  if (!rate || !(pricePerYard >= 0)) return null;
  const [min, max] = rate.yards;
  return { low: rate.price + min * pricePerYard, high: rate.price + max * pricePerYard };
}
