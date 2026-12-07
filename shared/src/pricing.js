/**
 * Garment price = style base price + the price deltas of the chosen options.
 * Shared so the configurator preview and the server's cart/order totals agree.
 *   selections: { groupKey: optionKey | optionKey[] }
 */
export function computeStylePrice(style, selections = {}) {
  let total = Number(style?.basePrice) || 0;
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
  const subtotal = items.reduce((n, i) => n + (Number(i.unitPrice) || 0) * (Number(i.qty) || 1), 0);
  const deliveryFee = deliveryFeeFor(delivery, subtotal, deliveryRules);
  const discount = 0;
  const total = subtotal + deliveryFee - discount;
  const dueNow = paymentPlan === 'deposit' ? Math.min(total, Math.ceil((total * depositPct) / 100 / 100) * 100) : total;
  return { subtotal, deliveryFee, discount, total, dueNow, balance: total - dueNow };
}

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
