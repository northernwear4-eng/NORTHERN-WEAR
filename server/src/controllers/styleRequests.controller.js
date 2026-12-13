/**
 * "Your own style": a customer sends us a design (photos and a description) to be sewn in
 * one of our fabrics, the workshop prices it, and the customer buys it like any other
 * garment.
 *
 * Pricing a request creates a private Style (customFor: the customer, never published)
 * holding the price and turnaround. The customer puts that style in their bag, and from
 * there the usual flow takes over: measurements, payment, the order board. Paying for it
 * marks the request ordered (services/orders/styleRequests.js).
 */
import crypto from 'node:crypto';
import { GARMENT_LABELS } from '@northwear/shared/constants';
import { customStyleEstimate } from '@northwear/shared/pricing';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { StyleRequest, Style, Fabric } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok, created } from '../utils/respond.js';
import { storage } from '../services/storage/index.js';
import { sendEmail } from '../services/email/mailer.js';

const FABRIC_VIEW = 'name slug hex pattern swatch images pricePerYard published';
const naira = (n) => `₦${Math.round(n || 0).toLocaleString('en-NG')}`;
const garment = (r) => GARMENT_LABELS[r.category] || 'Garment';
const accountUrl = () => `${env.CLIENT_URL}/account/your-styles`;

/** The shape both sides read; the team also sees who asked and who priced it. */
function view(r, { team = false } = {}) {
  const f = r.fabric && typeof r.fabric === 'object' ? r.fabric : null;
  const o = r.order && typeof r.order === 'object' ? r.order : null;
  return {
    id: String(r._id),
    status: r.status,
    category: r.category,
    garment: garment(r),
    gender: r.gender,
    description: r.description,
    photos: r.photos || [],
    fabric: f && {
      id: String(f._id),
      name: f.name,
      slug: f.slug,
      hex: f.hex,
      pattern: f.pattern,
      swatch: f.swatch?.url || null,
      images: (f.images || []).slice(0, 1),
      pricePerYard: f.pricePerYard,
      available: f.published !== false,
    },
    estimate: f ? customStyleEstimate(r.category, f.pricePerYard) : null,
    quote: r.quote?.price
      ? { price: r.quote.price, turnaroundDays: r.quote.turnaroundDays, message: r.quote.message || null, at: r.quote.at, ...(team && { by: r.quote.by?.name || null }) }
      : null,
    declineMessage: r.declineMessage || null,
    styleId: r.style ? String(r.style._id || r.style) : null,
    order: o ? { id: String(o._id), orderNo: o.orderNo } : null,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    ...(team && {
      customer: r.user && typeof r.user === 'object' ? { id: String(r.user._id), name: r.user.name, email: r.user.email, phone: r.user.phone || null } : null,
    }),
  };
}

const populateFor = (q, team) => {
  q.populate({ path: 'fabric', select: FABRIC_VIEW, options: { withDeleted: true } }).populate('order', 'orderNo');
  if (team) q.populate('user', 'name email phone').populate('quote.by', 'name');
  return q;
};

/* ── Customers ── */

export async function uploadSignature(req, res) {
  return ok(res, storage.uploadParams({ folder: `style-requests/${req.user._id}`, publicId: crypto.randomUUID(), maxBytes: 8 * 1024 * 1024 }));
}

export async function create(req, res) {
  const b = req.body;
  const fabric = await Fabric.findOne({ _id: b.fabric, published: true }, '_id').lean();
  if (!fabric) throw AppError.badRequest('That fabric isn’t available right now. Choose another one.', { fabric: 'No longer available' });
  // A handful of open requests is plenty; this stops a stuck button from sending dozens.
  const open = await StyleRequest.countDocuments({ user: req.user._id, status: 'new' });
  if (open >= 10) throw AppError.conflict('You have 10 designs waiting for a price already. We’ll get back to you on those first.');
  const r = await StyleRequest.create({
    user: req.user._id,
    fabric: fabric._id,
    category: b.category,
    gender: b.gender,
    description: b.description,
    photos: b.photos.map((p) => ({ url: p.url, publicId: p.publicId, alt: p.alt || '' })),
  });
  return created(res, view(await populateFor(StyleRequest.findById(r._id), false).lean()));
}

export async function mine(req, res) {
  const list = await populateFor(StyleRequest.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50), false).lean();
  return ok(res, list.map((r) => view(r)));
}

/** The customer changes their mind. A priced style leaves their bag with it. */
export async function cancel(req, res) {
  const r = await StyleRequest.findOne({ _id: req.params.id, user: req.user._id });
  if (!r) throw AppError.notFound('We couldn’t find that design.');
  if (!['new', 'quoted'].includes(r.status)) throw AppError.conflict('This design can’t be withdrawn now.');
  r.status = 'cancelled';
  r.closedBy = req.user._id;
  await r.save();
  await retireStyle(r);
  return ok(res, view(await populateFor(StyleRequest.findById(r._id), false).lean()));
}

/* ── The team ── */

export async function adminList(req, res) {
  const { status } = req.query;
  const filter = status === 'all' ? {} : status === 'open' ? { status: { $in: ['new', 'quoted'] } } : { status };
  const list = await populateFor(StyleRequest.find(filter).sort({ createdAt: -1 }).limit(200), true).lean();
  // Waiting for a price first, then the rest, newest first within each.
  list.sort((a, b) => (b.status === 'new') - (a.status === 'new'));
  const counts = Object.fromEntries((await StyleRequest.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])).map((c) => [c._id, c.n]));
  return ok(res, { items: list.map((r) => view(r, { team: true })), counts });
}

/**
 * Prices a request (or re-prices it). Creates the private style the customer will buy,
 * or updates it, so a bag that already holds it shows the new price.
 */
export async function quote(req, res) {
  const r = await StyleRequest.findById(req.params.id).populate('fabric', FABRIC_VIEW).populate('user', 'name email');
  if (!r) throw AppError.notFound('That request no longer exists.');
  if (!['new', 'quoted'].includes(r.status)) throw AppError.conflict('This request is closed, so it can’t be priced.');
  if (!r.fabric || r.fabric.published === false) throw AppError.conflict('The fabric for this design is no longer in the library. Put it back, or turn the request down.');
  const { price, turnaroundDays, message } = req.body;

  const fields = {
    name: `Custom ${garment(r)} in ${r.fabric.name}`,
    category: r.category,
    gender: r.gender,
    basePrice: price,
    turnaroundDays,
    description: r.description,
    images: r.photos.length ? r.photos.map((p) => ({ url: p.url, publicId: p.publicId, alt: `${r.user?.name || 'The customer'}’s design` })) : [...(r.fabric.images || []).slice(0, 1)],
    allowedFabrics: [r.fabric._id],
    defaultFabric: r.fabric._id,
    optionGroups: [],
    published: false,
    tryOnEnabled: false,
    customFor: r.user._id,
  };
  let style = r.style ? await Style.findById(r.style) : null;
  if (style) style.set(fields);
  else style = new Style({ ...fields, slug: `custom-${r._id}` });
  await style.save();

  const first = r.status === 'new';
  r.set({ status: 'quoted', style: style._id, quote: { price, turnaroundDays, message: message || undefined, by: req.user._id, at: new Date() } });
  await r.save();

  await sendEmail(r.user.email, 'styleQuoted', {
    name: r.user.name,
    garment: garment(r),
    fabric: r.fabric.name,
    price: naira(price),
    turnaroundDays,
    message: message || null,
    repriced: !first,
    url: accountUrl(),
  }).catch((err) => logger.warn({ err: err.message, request: String(r._id) }, 'Style quote email failed'));

  return ok(res, view(await populateFor(StyleRequest.findById(r._id), true).lean(), { team: true }));
}

export async function decline(req, res) {
  const r = await StyleRequest.findById(req.params.id).populate('fabric', 'name').populate('user', 'name email');
  if (!r) throw AppError.notFound('That request no longer exists.');
  if (!['new', 'quoted'].includes(r.status)) throw AppError.conflict('This request is already closed.');
  r.set({ status: 'declined', declineMessage: req.body.message, closedBy: req.user._id });
  await r.save();
  await retireStyle(r);
  await sendEmail(r.user.email, 'styleDeclined', { name: r.user.name, garment: garment(r), fabric: r.fabric?.name || 'your fabric', message: req.body.message, url: accountUrl() }).catch((err) =>
    logger.warn({ err: err.message, request: String(r._id) }, 'Style decline email failed')
  );
  return ok(res, view(await populateFor(StyleRequest.findById(r._id), true).lean(), { team: true }));
}

/** A closed request's private style can no longer be bought; a bag holding it marks it unavailable. */
async function retireStyle(r) {
  if (!r.style) return;
  const style = await Style.findById(r.style);
  if (style && !style.deletedAt) await style.softDelete();
}

