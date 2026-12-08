import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Review, Order, Style } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { paginate } from '../utils/paginate.js';
import { AppError } from '../utils/AppError.js';
import { storage } from '../services/storage/index.js';

/** "Amina Y." — reviews never show a full name. */
const shortName = (name = '') => {
  const [first, ...rest] = name.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first || 'Customer';
};

const reviewView = (r, { admin = false } = {}) => ({
  id: String(r._id),
  rating: r.rating,
  text: r.text || null,
  images: r.images || [],
  author: shortName(r.user?.name),
  createdAt: r.createdAt,
  ...(admin
    ? {
        approved: r.approved,
        customer: r.user ? { id: String(r.user._id), name: r.user.name, email: r.user.email } : null,
        order: r.order ? { id: String(r.order._id || r.order), orderNo: r.order.orderNo } : null,
        style: r.style ? { id: String(r.style._id || r.style), name: r.style.name, slug: r.style.slug } : null,
      }
    : {}),
});

export async function uploadSignature(req, res) {
  return ok(res, storage.uploadParams({ folder: `reviews/${req.user._id}`, publicId: crypto.randomUUID(), maxBytes: 8 * 1024 * 1024 }));
}

export async function create(req, res) {
  const b = req.body;
  const order = await Order.findOne({ _id: b.order, user: req.user._id }).lean();
  if (!order) throw AppError.notFound('We couldn’t find that order.');
  if (order.status !== 'delivered') throw AppError.conflict('You can review your order once you’ve collected it.');
  const styles = order.items.filter((i) => i.style).map((i) => String(i.style));
  const style = b.style || styles[0];
  if (!style) throw AppError.badRequest('Reviews are for garments we made for you. This order only had Market items.');
  if (!styles.includes(String(style))) throw AppError.badRequest('That style isn’t on this order.', { style: 'Not on this order' });
  const own = `reviews/${req.user._id}/`;
  if (b.images.some((id) => !id.includes(own))) throw AppError.badRequest('Please upload photos again.', { images: 'Upload again' });

  try {
    const r = await Review.create({ user: req.user._id, order: order._id, style, rating: b.rating, text: b.text, images: b.images.map((id) => storage.publicUrl(id)) });
    return created(res, { id: String(r._id), rating: r.rating, text: r.text, approved: r.approved, createdAt: r.createdAt });
  } catch (err) {
    if (err.code === 11000) throw AppError.conflict('You’ve already reviewed this order. Thank you!');
    throw err;
  }
}

/** Approved reviews for a style, with the rating summary. */
export async function forStyle(req, res) {
  const style = await Style.findOne({ slug: req.params.slug, published: true }, '_id').lean();
  if (!style) throw AppError.notFound('We couldn’t find that style.');
  const filter = { style: style._id, approved: true };
  const [{ items, meta }, agg] = await Promise.all([
    paginate(Review, { filter, page: req.query.page, limit: req.query.limit || 6, populate: { path: 'user', select: 'name' }, defaultSort: '-createdAt' }),
    Review.aggregate([{ $match: { style: new mongoose.Types.ObjectId(style._id), approved: true } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]),
  ]);
  const count = agg.reduce((n, g) => n + g.n, 0);
  const sum = agg.reduce((n, g) => n + g._id * g.n, 0);
  const distribution = Object.fromEntries([5, 4, 3, 2, 1].map((s) => [s, agg.find((g) => g._id === s)?.n || 0]));
  return ok(res, { items: items.map((r) => reviewView(r)), summary: { count, average: count ? Math.round((sum / count) * 10) / 10 : null, distribution } }, meta);
}

/* ───────────────────────── Admin ──────────────────────────── */
export async function adminList(req, res) {
  const filter = req.query.approved === 'all' ? {} : { approved: req.query.approved === 'true' };
  const { items, meta } = await paginate(Review, {
    filter,
    page: req.query.page,
    limit: req.query.limit,
    populate: [
      { path: 'user', select: 'name email' },
      { path: 'order', select: 'orderNo' },
      { path: 'style', select: 'name slug' },
    ],
  });
  return ok(res, items.map((r) => reviewView(r, { admin: true })), meta);
}

export async function moderate(req, res) {
  const r = await Review.findByIdAndUpdate(req.params.id, { approved: req.body.approved }, { new: true });
  if (!r) throw AppError.notFound();
  return ok(res, { id: String(r._id), approved: r.approved });
}

export async function remove(req, res) {
  const r = await Review.findByIdAndDelete(req.params.id);
  if (!r) throw AppError.notFound();
  return ok(res, { id: req.params.id });
}
