/**
 * Market rules shared by the shop pages, the bag, checkout and payment
 * fulfilment: how a product is shown, how a line is priced and checked
 * against the shelf, and how stock comes off when the money arrives.
 */
import { LOW_STOCK_AT, PRODUCT_MAX_QTY, unitLabel } from '@northwear/shared/constants';
import logger from '../../config/logger.js';
import { Product } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';

export const PRODUCT_FIELDS = 'name slug category summary images price compareAtPrice unit minQty stock variants variantLabel published featured soldCount';

const stockOf = (p, variant) => (variant ? variant.stock || 0 : p.variants?.length ? p.variants.reduce((n, v) => n + (v.stock || 0), 0) : p.stock || 0);
/** Shoppers see "in stock" or "only N left", never the exact count of a healthy shelf. */
const shelf = (n) => ({ inStock: n > 0, left: n > 0 && n <= LOW_STOCK_AT ? n : null });

/** The lowest price a product sells for (options can be dearer). */
export const fromPrice = (p) => Math.min(p.price, ...(p.variants || []).map((v) => v.price ?? p.price));

/** A product as a shopper sees it, in a grid (`full: false`) or on its own page. */
export function productView(p, { full = false } = {}) {
  const category = p.category && typeof p.category === 'object' && p.category.name ? { id: String(p.category._id), name: p.category.name, slug: p.category.slug } : null;
  const total = stockOf(p);
  const base = {
    id: String(p._id),
    name: p.name,
    slug: p.slug,
    category,
    summary: p.summary || '',
    image: p.images?.[0] || null,
    hoverImage: p.images?.[1] || null,
    price: fromPrice(p),
    priceVaries: (p.variants || []).some((v) => v.price != null && v.price !== p.price),
    compareAtPrice: p.compareAtPrice > p.price ? p.compareAtPrice : null,
    unit: p.unit,
    minQty: p.minQty || 1,
    featured: !!p.featured,
    ...shelf(total),
  };
  if (!full) return base;
  return {
    ...base,
    description: p.description || '',
    details: p.details || [],
    images: p.images || [],
    tags: p.tags || [],
    variantLabel: p.variantLabel || 'Option',
    variants: (p.variants || []).map((v) => ({ id: String(v._id), label: v.label, price: v.price ?? p.price, ...shelf(v.stock || 0) })),
  };
}

/**
 * Checks one market line against the live product and prices it.
 * Throws a field error the product page or the bag can show.
 */
export function priceProductLine(product, variantId, qty) {
  if (!product || !product.published) throw AppError.badRequest('This product is no longer in the Market.', { product: 'No longer available' });
  let variant = null;
  if (product.variants?.length) {
    variant = variantId ? product.variants.find((v) => String(v._id) === String(variantId)) : null;
    if (!variant) throw AppError.badRequest(`Choose a ${(product.variantLabel || 'option').toLowerCase()}.`, { variant: `Choose a ${(product.variantLabel || 'option').toLowerCase()}` });
  }
  const unit = product.unit || 'piece';
  const min = product.minQty || 1;
  if (qty < min) throw AppError.badRequest(`${product.name} is sold from ${min} ${unitLabel(unit, min)}.`, { qty: `At least ${min} ${unitLabel(unit, min)}` });
  if (qty > PRODUCT_MAX_QTY) throw AppError.badRequest(`Up to ${PRODUCT_MAX_QTY} at a time.`, { qty: `Up to ${PRODUCT_MAX_QTY}` });
  const left = stockOf(product, variant);
  if (left <= 0) throw AppError.conflict(`${product.name}${variant ? ` (${variant.label})` : ''} has just sold out.`, { qty: 'Sold out' });
  if (qty > left) throw AppError.conflict(`Only ${left} ${unitLabel(unit, left)} of ${product.name}${variant ? ` (${variant.label})` : ''} left.`, { qty: `Only ${left} left` });
  return { unitPrice: variant?.price ?? product.price, variant, variantLabel: variant?.label || null, unit, left };
}

/** The bag's view of a product line: never throws, just says what's wrong. */
export function productLineState(product, variantId, qty) {
  try {
    return { ok: true, ...priceProductLine(product, variantId, qty) };
  } catch (err) {
    return { ok: false, problem: err.message, left: product ? stockOf(product, product.variants?.find((v) => String(v._id) === String(variantId))) : 0 };
  }
}

/**
 * Takes sold goods off the shelf once a payment is confirmed. The money is
 * already taken, so a shortfall (two people paying for the last one at the
 * same moment) never blocks the order: it's logged and returned for the team.
 */
export async function takeStock(lines) {
  const short = [];
  for (const line of lines.filter((l) => l.kind === 'product')) {
    const filter = line.variant
      ? { _id: line.product, variants: { $elemMatch: { _id: line.variant, stock: { $gte: line.qty } } } }
      : { _id: line.product, stock: { $gte: line.qty } };
    const update = line.variant
      ? { $inc: { 'variants.$[v].stock': -line.qty, soldCount: line.qty } }
      : { $inc: { stock: -line.qty, soldCount: line.qty } };
    const options = line.variant ? { arrayFilters: [{ 'v._id': line.variant }] } : {};
    const res = await Product.updateOne(filter, update, options).setOptions({ withDeleted: true });
    if (!res.modifiedCount) {
      // Not enough left: take what there is, so the shelf never shows stock we don't have.
      if (line.variant) await Product.updateOne({ _id: line.product }, { $set: { 'variants.$[v].stock': 0 }, $inc: { soldCount: line.qty } }, { arrayFilters: [{ 'v._id': line.variant }] }).setOptions({ withDeleted: true });
      else await Product.updateOne({ _id: line.product }, { $set: { stock: 0 }, $inc: { soldCount: line.qty } }).setOptions({ withDeleted: true });
      short.push(`${line.productName}${line.variantLabel ? ` (${line.variantLabel})` : ''}`);
      logger.warn({ product: String(line.product), qty: line.qty }, 'Market item sold beyond its stock');
    }
  }
  return short;
}
