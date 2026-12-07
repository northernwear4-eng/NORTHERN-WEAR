/**
 * The bag. Guests have one by cookie, customers by account; claimGuestData
 * merges the two on sign-in. Prices are recomputed from the catalogue on
 * every read, so a stale bag can never undercharge.
 */
import { computeStylePrice, sanitizeSelections, defaultSelections, selectionLabels } from '@northwear/shared/pricing';
import { Cart, Style, Fabric, MeasurementProfile } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { storage } from '../services/storage/index.js';
import { STYLE_FIELDS, FABRIC_FIELDS, priceLine, orderSettings } from '../services/orders/pricing.js';

const MAX_LINES = 30;

export const CART_POPULATE = [
  { path: 'items.style', select: STYLE_FIELDS },
  { path: 'items.fabric', select: FABRIC_FIELDS },
  { path: 'items.measurementProfile', select: 'label unit gender' },
  { path: 'items.tryOnJob', select: 'resultImage purgedAt' },
];

const cartFilter = (req) => (req.user ? { user: req.user._id } : req.guestId ? { guestId: req.guestId } : null);

/** Reads the cart, refreshes prices and returns the client shape. */
export async function cartView(filter) {
  const cart = filter ? await Cart.findOne(filter).populate(CART_POPULATE) : null;
  const settings = await orderSettings();
  if (!cart) return { items: [], itemCount: 0, subtotal: 0, ...settings };

  let dirty = false;
  const items = cart.items.map((item) => {
    const style = item.style && typeof item.style === 'object' ? item.style : null;
    const available = !!style?.published;
    const selections = available ? { ...defaultSelections(style), ...sanitizeSelections(style, item.selections) } : item.selections || {};
    const price = available ? computeStylePrice(style, selections) : item.unitPrice;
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
      available,
      style: style
        ? { id: String(style._id), name: style.name, slug: style.slug, image: style.images?.[0] || null, category: style.category, turnaroundDays: style.turnaroundDays }
        : null,
      fabric: fabric ? { id: String(fabric._id), name: fabric.name, slug: fabric.slug, hex: fabric.hex, pattern: fabric.pattern, swatch: fabric.swatch?.url || null } : null,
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
    itemCount: live.reduce((n, i) => n + i.qty, 0),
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
  String(a.style) === String(b.style) &&
  String(a.fabric || '') === String(b.fabric || '') &&
  (a.monogram || '') === (b.monogram || '') &&
  String(a.measurementProfile || '') === String(b.measurementProfile || '') &&
  JSON.stringify(a.selections || {}) === JSON.stringify(b.selections || {}) &&
  !a.tryOnJob;

export async function addItem(req, res) {
  const filter = cartFilter(req);
  if (!filter) throw AppError.badRequest('Please enable cookies to use the bag.');
  const style = await Style.findById(req.body.style, STYLE_FIELDS).lean();
  const line = priceLine({ style, fabric: req.body.fabric, selections: req.body.selections, monogram: req.body.monogram });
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

export async function updateItem(req, res) {
  const filter = cartFilter(req);
  const cart = filter && (await Cart.findOne(filter));
  const item = cart?.items.id(req.params.itemId);
  if (!item) throw AppError.notFound('That item is no longer in your bag.');
  const b = req.body;
  if (b.qty !== undefined) item.qty = b.qty;
  if (b.measurementProfile !== undefined) item.measurementProfile = await checkProfile(req, b.measurementProfile);
  if (b.fabric !== undefined || b.selections !== undefined || b.monogram !== undefined) {
    const style = await Style.findById(item.style, STYLE_FIELDS).lean();
    const line = priceLine({
      style,
      fabric: b.fabric ?? item.fabric,
      selections: b.selections ?? item.selections,
      monogram: b.monogram !== undefined ? b.monogram : item.monogram,
    });
    Object.assign(item, { fabric: line.fabric, selections: line.selections, monogram: line.monogram, unitPrice: line.unitPrice });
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
