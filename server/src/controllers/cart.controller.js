/**
 * The bag. Guests have one by cookie, customers by account; claimGuestData
 * merges the two on sign-in. Prices are recomputed from the catalogue on
 * every read, so a stale bag can never undercharge.
 *
 * Two kinds of line share it: made-to-measure garments from the configurator
 * ('tailored') and ready-made Market products ('product'). Market cloth can
 * carry a `sewing` part ("sew it for me"), which makes the line workshop work.
 */
import { computeStylePrice, sanitizeSelections, defaultSelections, selectionLabels, sewingFor } from '@northwear/shared/pricing';
import { unitLabel } from '@northwear/shared/constants';
import { Cart, Style, Fabric, MeasurementProfile, Product } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { storage } from '../services/storage/index.js';
import { STYLE_FIELDS, FABRIC_FIELDS, priceLine, orderSettings, styleOpenTo } from '../services/orders/pricing.js';
import { PRODUCT_FIELDS, priceProductLine, productLineState } from '../services/market/index.js';

const MAX_LINES = 30;

export const CART_POPULATE = [
  { path: 'items.style', select: STYLE_FIELDS },
  { path: 'items.fabric', select: FABRIC_FIELDS },
  { path: 'items.measurementProfile', select: 'label unit gender' },
  { path: 'items.tryOnJob', select: 'resultImage purgedAt' },
  { path: 'items.product', select: PRODUCT_FIELDS, populate: { path: 'category', select: 'name slug' }, options: { withDeleted: true } },
  { path: 'items.sewing.style', select: STYLE_FIELDS },
];

/** The sewing part of a Market cloth line, re-priced from the style. `problem` when we no longer offer it. */
function sewingView(item) {
  if (!item.sewing) return { sewing: null, problem: null, dirty: false };
  const style = item.sewing.style && typeof item.sewing.style === 'object' ? item.sewing.style : null;
  const offer = style?.published ? sewingFor(style) : null;
  let dirty = false;
  let priceChanged = null;
  if (offer && offer.price !== item.sewing.price) {
    priceChanged = { from: item.sewing.price, to: offer.price };
    item.sewing.price = offer.price;
    dirty = true;
  }
  return {
    sewing: {
      style: style ? { id: String(style._id), name: style.name, slug: style.slug, image: style.images?.[0] || null, turnaroundDays: style.turnaroundDays } : null,
      price: item.sewing.price,
      yards: offer?.yards || null,
      notes: item.sewing.notes || null,
      priceChanged,
    },
    problem: offer ? null : 'We no longer sew this style from Market cloth. Remove it, or add the cloth on its own.',
    dirty,
  };
}

/** A Market line: checked against the shelf on every read, so the bag says "only 2 left" before checkout does. */
function productLineView(item) {
  const product = item.product && typeof item.product === 'object' ? item.product : null;
  const live = product && !product.deletedAt ? product : null;
  const state = productLineState(live, item.variant, item.qty);
  const sew = sewingView(item);
  let priceChanged = null;
  if (state.ok && state.unitPrice !== item.unitPrice) {
    priceChanged = { from: item.unitPrice, to: state.unitPrice };
    item.unitPrice = state.unitPrice;
  }
  const profile = item.measurementProfile && typeof item.measurementProfile === 'object' ? item.measurementProfile : null;
  const variant = product?.variants?.find((v) => String(v._id) === String(item.variant));
  return {
    view: {
      id: String(item._id),
      kind: 'product',
      available: state.ok && !sew.problem,
      problem: state.ok ? sew.problem : state.problem,
      product: product
        ? { id: String(product._id), name: product.name, slug: product.slug, image: product.images?.[0] || null, unit: product.unit, minQty: product.minQty || 1, category: product.category?.name || null }
        : null,
      variant: variant ? { id: String(variant._id), label: variant.label } : null,
      variantLabel: product?.variantLabel || null,
      qty: item.qty,
      unitPrice: item.unitPrice,
      lineTotal: item.unitPrice * item.qty + (sew.sewing?.price || 0),
      priceChanged,
      left: state.left ?? null,
      sewing: sew.sewing,
      measurementProfile: sew.sewing && profile ? { id: String(profile._id), label: profile.label, unit: profile.unit } : null,
    },
    dirty: !!priceChanged || sew.dirty,
  };
}

/** How many things a line adds to the bag count: a 6-yard length of cloth is one item, not six. */
export const bagCount = (line) => (line.kind === 'product' && line.product?.unit === 'yard' ? 1 : line.qty);

const cartFilter = (req) => (req.user ? { user: req.user._id } : req.guestId ? { guestId: req.guestId } : null);

/** Reads the cart, refreshes prices and returns the client shape. */
export async function cartView(filter) {
  const cart = filter ? await Cart.findOne(filter).populate(CART_POPULATE) : null;
  const settings = await orderSettings();
  if (!cart) return { items: [], itemCount: 0, subtotal: 0, ...settings };

  let dirty = false;
  const items = cart.items.map((item) => {
    if (item.kind === 'product') {
      const line = productLineView(item);
      dirty ||= line.dirty;
      return line.view;
    }
    const style = item.style && typeof item.style === 'object' ? item.style : null;
    // A line in the customer's own fabric needs a style we still make from customers' cloth.
    const available = styleOpenTo(style, filter.user) && (!item.ownFabric || !!sewingFor(style));
    const selections = available ? { ...defaultSelections(style), ...sanitizeSelections(style, item.selections) } : item.selections || {};
    const price = available ? computeStylePrice(style, selections, { ownFabric: !!item.ownFabric }) : item.unitPrice;
    let priceChanged = null;
    if (available && price !== item.unitPrice) {
      priceChanged = { from: item.unitPrice, to: price };
      item.unitPrice = price;
      dirty = true;
    }
    const job = item.tryOnJob && typeof item.tryOnJob === 'object' ? item.tryOnJob : null;
    const fabric = item.fabric && typeof item.fabric === 'object' ? item.fabric : null;
    const profile = item.measurementProfile && typeof item.measurementProfile === 'object' ? item.measurementProfile : null;
    return {
      id: String(item._id),
      kind: 'tailored',
      available,
      style: style
        ? { id: String(style._id), name: style.name, slug: style.slug, image: style.images?.[0] || null, category: style.category, turnaroundDays: style.turnaroundDays, custom: !!style.customFor }
        : null,
      fabric: fabric && !item.ownFabric ? { id: String(fabric._id), name: fabric.name, slug: fabric.slug, hex: fabric.hex, pattern: fabric.pattern, swatch: fabric.swatch?.url || null } : null,
      ownFabric: item.ownFabric ? { description: item.ownFabric.description, yards: item.ownFabric.yards || null, handover: item.ownFabric.handover } : null,
      selections,
      selectionLabels: available ? selectionLabels(style, selections) : [],
      monogram: item.monogram || null,
      qty: item.qty,
      unitPrice: price,
      lineTotal: price * item.qty,
      priceChanged,
      measurementProfile: profile ? { id: String(profile._id), label: profile.label, unit: profile.unit } : null,
      tryOnJob: job ? String(job._id) : null,
      tryOnImageUrl: job?.resultImage?.publicId && !job.purgedAt ? storage.signedUrl(job.resultImage.publicId, { expiresIn: 6 * 3600 }) : null,
    };
  });
  if (dirty) await cart.save();

  const live = items.filter((i) => i.available);
  return {
    items,
    itemCount: live.reduce((n, i) => n + bagCount(i), 0),
    subtotal: live.reduce((n, i) => n + i.lineTotal, 0),
    ...settings,
  };
}

export async function getCart(req, res) {
  return ok(res, await cartView(cartFilter(req)));
}

async function checkProfile(req, id) {
  if (!id) return null;
  if (!req.user) throw AppError.badRequest('Sign in to use a measurement profile.', { measurementProfile: 'Sign in first' });
  const exists = await MeasurementProfile.exists({ _id: id, user: req.user._id });
  if (!exists) throw AppError.badRequest('Choose one of your measurement profiles.', { measurementProfile: 'Not found' });
  return id;
}

const sameLine = (a, b) =>
  (a.kind || 'tailored') === 'tailored' &&
  String(a.style) === String(b.style) &&
  String(a.fabric || '') === String(b.fabric || '') &&
  JSON.stringify(a.ownFabric || null) === JSON.stringify(b.ownFabric || null) &&
  (a.monogram || '') === (b.monogram || '') &&
  String(a.measurementProfile || '') === String(b.measurementProfile || '') &&
  JSON.stringify(a.selections || {}) === JSON.stringify(b.selections || {}) &&
  !a.tryOnJob;

export async function addItem(req, res) {
  const filter = cartFilter(req);
  if (!filter) throw AppError.badRequest('Please enable cookies to use the bag.');
  const style = await Style.findById(req.body.style, STYLE_FIELDS).lean();
  const line = priceLine({ style, fabric: req.body.fabric, ownFabric: req.body.ownFabric, selections: req.body.selections, monogram: req.body.monogram, userId: req.user?._id });
  if (line.fabric && !(await Fabric.exists({ _id: line.fabric, published: true })))
    throw AppError.badRequest('That fabric isn’t available right now.', { fabric: 'Choose another fabric' });
  const measurementProfile = await checkProfile(req, req.body.measurementProfile);

  const cart = (await Cart.findOne(filter)) || new Cart({ ...filter, items: [] });
  const candidate = { ...line, measurementProfile, qty: req.body.qty };
  let existing = cart.items.find((i) => sameLine(i, candidate));
  if (existing) {
    existing.qty = Math.min(20, existing.qty + candidate.qty);
    existing.unitPrice = line.unitPrice;
  } else {
    if (cart.items.length >= MAX_LINES) throw AppError.badRequest('Your bag is full. Check out or remove something first.');
    cart.items.push(candidate);
    existing = cart.items[cart.items.length - 1];
  }
  await cart.save();
  return created(res, { addedId: String(existing._id), cart: await cartView(filter) });
}

/** The sewing asked for with Market cloth, checked: only cloth by the yard, only styles we sew. */
async function checkSewing(product, input) {
  if (!input) return null;
  if (product?.unit !== 'yard') throw AppError.badRequest('Only cloth sold by the yard can be sewn.', { sewing: 'Only cloth sold by the yard' });
  const style = await Style.findOne({ _id: input.style, published: true }, STYLE_FIELDS).lean();
  const offer = sewingFor(style);
  if (!offer) throw AppError.badRequest('We can’t sew that style from Market cloth. Please choose another.', { 'sewing.style': 'Choose another style' });
  return { style: style._id, price: offer.price, notes: input.notes || undefined };
}

/**
 * Adds a Market product (or more of one already in the bag). Cloth to be sewn is always its
 * own line, one garment each; plain goods of the same kind merge into one line.
 */
export async function addProduct(req, res) {
  const filter = cartFilter(req);
  if (!filter) throw AppError.badRequest('Please enable cookies to use the bag.');
  const product = await Product.findById(req.body.product, PRODUCT_FIELDS).lean();
  const sewing = await checkSewing(product, req.body.sewing);
  const cart = (await Cart.findOne(filter)) || new Cart({ ...filter, items: [] });
  const variant = req.body.variant || null;
  const same = (i) => i.kind === 'product' && String(i.product) === String(req.body.product) && String(i.variant || '') === String(variant || '');
  let existing = sewing ? null : cart.items.find((i) => same(i) && !i.sewing);
  const qty = (existing?.qty || 0) + req.body.qty;
  const line = priceProductLine(product, variant, qty);
  // Stock is checked across the whole bag: this line plus any other line of the same cloth.
  const elsewhere = cart.items.filter((i) => same(i) && i !== existing).reduce((n, i) => n + i.qty, 0);
  if (elsewhere && qty + elsewhere > line.left) {
    const left = Math.max(0, line.left - elsewhere);
    throw AppError.conflict(`Only ${line.left} ${unitLabel(line.unit, line.left)} of ${product.name} left, and ${elsewhere} ${elsewhere === 1 ? 'is' : 'are'} already in your bag.`, { qty: left ? `Up to ${left} more` : 'All in your bag already' });
  }
  if (existing) Object.assign(existing, { qty, unitPrice: line.unitPrice });
  else {
    if (cart.items.length >= MAX_LINES) throw AppError.badRequest('Your bag is full. Check out or remove something first.');
    cart.items.push({ kind: 'product', product: product._id, variant: line.variant?._id, qty, unitPrice: line.unitPrice, ...(sewing && { sewing }) });
    existing = cart.items[cart.items.length - 1];
  }
  await cart.save();
  return created(res, { addedId: String(existing._id), cart: await cartView(filter) });
}

export async function updateItem(req, res) {
  const filter = cartFilter(req);
  const cart = filter && (await Cart.findOne(filter));
  const item = cart?.items.id(req.params.itemId);
  if (!item) throw AppError.notFound('That item is no longer in your bag.');
  const b = req.body;
  if (item.kind === 'product') {
    if (b.qty === undefined) throw AppError.badRequest('Only the quantity of a Market item can change.');
    const product = await Product.findById(item.product, PRODUCT_FIELDS).lean();
    const line = priceProductLine(product, item.variant, b.qty);
    Object.assign(item, { qty: b.qty, unitPrice: line.unitPrice });
    await cart.save();
    return ok(res, await cartView(filter));
  }
  if (b.qty !== undefined && b.qty > 20) throw AppError.badRequest('Up to 20 of one garment at a time.', { qty: 'Up to 20' });
  if (b.qty !== undefined) item.qty = b.qty;
  if (b.measurementProfile !== undefined) item.measurementProfile = await checkProfile(req, b.measurementProfile);
  if (b.fabric !== undefined || b.ownFabric !== undefined || b.selections !== undefined || b.monogram !== undefined) {
    const style = await Style.findById(item.style, STYLE_FIELDS).lean();
    // Choosing one of our fabrics ends "own fabric"; otherwise the line keeps whatever it had.
    const ownFabric = b.ownFabric !== undefined ? b.ownFabric : b.fabric ? null : item.ownFabric?.toObject?.() || item.ownFabric;
    const line = priceLine({
      style,
      ownFabric,
      fabric: b.fabric ?? item.fabric,
      selections: b.selections ?? item.selections,
      monogram: b.monogram !== undefined ? b.monogram : item.monogram,
      userId: req.user?._id,
    });
    Object.assign(item, { fabric: line.fabric, ownFabric: line.ownFabric, selections: line.selections, monogram: line.monogram, unitPrice: line.unitPrice });
    item.markModified('selections');
  }
  await cart.save();
  return ok(res, await cartView(filter));
}

export async function removeItem(req, res) {
  const filter = cartFilter(req);
  if (filter) await Cart.updateOne(filter, { $pull: { items: { _id: req.params.itemId } } });
  return ok(res, await cartView(filter));
}

export async function clearCart(req, res) {
  const filter = cartFilter(req);
  if (filter) await Cart.updateOne(filter, { $set: { items: [] } });
  return ok(res, await cartView(filter));
}
