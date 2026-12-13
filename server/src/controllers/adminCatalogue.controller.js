import { Style, Fabric, Collection, TryOnAsset, TryOnJob } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok, created } from '../utils/respond.js';
import { escapeRegex } from '../utils/paginate.js';
import { storage } from '../services/storage/index.js';

/* Shared CRUD for the three catalogue models. Slugs are unique, so a clash comes back as a field error. */
function crud(Model, { label, searchFields = ['name'], sortable = { name: 1 }, populate, baseFilter = {} } = {}) {
  const duplicate = (err) => {
    if (err?.code === 11000) throw AppError.conflict(`Another ${label} already uses this slug.`, { slug: 'Already in use. Pick another.' });
    throw err;
  };
  return {
    async list(req, res) {
      const { page, limit, q, sort } = req.query;
      const filter = { ...baseFilter };
      if (q) {
        const rx = new RegExp(escapeRegex(q), 'i');
        filter.$or = searchFields.map((f) => ({ [f]: rx }));
      }
      const order = sort && /^-?[\w.]+$/.test(sort) ? { [sort.replace(/^-/, '')]: sort.startsWith('-') ? -1 : 1 } : sortable;
      const query = Model.find(filter).sort(order).skip((page - 1) * limit).limit(limit).lean();
      if (populate) query.populate(populate);
      const [items, total] = await Promise.all([query, Model.countDocuments(filter)]);
      return ok(res, items, { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
    },
    async get(req, res) {
      const doc = await Model.findById(req.params.id).lean();
      if (!doc) throw AppError.notFound(`That ${label} no longer exists.`);
      return ok(res, doc);
    },
    async create(req, res) {
      const doc = await Model.create(req.body).catch(duplicate);
      return created(res, doc);
    },
    async update(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw AppError.notFound(`That ${label} no longer exists.`);
      // Undefined fields (an empty slug box) leave the stored value alone, so links never break silently.
      for (const [k, v] of Object.entries(req.body)) if (v !== undefined) doc.set(k, v);
      await doc.save().catch(duplicate);
      return ok(res, doc);
    },
    async remove(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw AppError.notFound(`That ${label} no longer exists.`);
      await doc.softDelete();
      return ok(res, { deleted: true });
    },
  };
}

// Styles made from one customer's design live with their request (Orders → Your own styles), not in the catalogue.
export const styles = crud(Style, { label: 'style', searchFields: ['name', 'category'], sortable: { createdAt: -1 }, baseFilter: { customFor: null } });
export const fabrics = crud(Fabric, { label: 'fabric', searchFields: ['name', 'material', 'colourFamily'], sortable: { material: 1, name: 1 } });
export const collections = crud(Collection, { label: 'collection', sortable: { order: 1 } });

/** Lightweight lists for pickers (style → fabrics, collection → styles). */
export async function options(_req, res) {
  const [s, f] = await Promise.all([Style.find({ customFor: null }, 'name slug category images tryOnEnabled').sort({ name: 1 }).lean(), Fabric.find({}, 'name slug hex material pattern swatch').sort({ name: 1 }).lean()]);
  return ok(res, { styles: s, fabrics: f });
}

/* ─────────────────────── Try-on assets ─────────────────────── */

export async function listAssets(req, res) {
  const filter = req.query.style ? { style: req.query.style } : {};
  const items = await TryOnAsset.find(filter).populate('style', 'name slug tryOnEnabled images').populate('fabric', 'name hex').sort({ createdAt: -1 }).lean();
  // Styles marked for try-on that have no garment image yet: the admin's to-do list.
  const covered = new Set((await TryOnAsset.distinct('style')).map(String));
  const missing = await Style.find({ tryOnEnabled: true, _id: { $nin: [...covered] } }, 'name slug').lean();
  return ok(res, items, { missing });
}

async function enforceSingleDefault(asset) {
  if (asset.isDefault) await TryOnAsset.updateMany({ style: asset.style, _id: { $ne: asset._id } }, { isDefault: false });
  else if (!(await TryOnAsset.exists({ style: asset.style, isDefault: true }))) await TryOnAsset.updateOne({ _id: asset._id }, { isDefault: true });
}

export async function createAsset(req, res) {
  if (!(await Style.exists({ _id: req.body.style }))) throw AppError.badRequest('Pick a style.', { style: 'Pick a style.' });
  if (req.body.fabric && (await TryOnAsset.exists({ style: req.body.style, fabric: req.body.fabric }))) {
    throw AppError.conflict('This style already has a garment image for that fabric.', { fabric: 'Already has an image. Edit that one instead.' });
  }
  const asset = await TryOnAsset.create({ ...req.body, fabric: req.body.fabric || null });
  await enforceSingleDefault(asset);
  return created(res, await TryOnAsset.findById(asset._id).lean());
}

export async function updateAsset(req, res) {
  const asset = await TryOnAsset.findByIdAndUpdate(req.params.id, { ...req.body, fabric: req.body.fabric || null }, { new: true });
  if (!asset) throw AppError.notFound('That garment image no longer exists.');
  await enforceSingleDefault(asset);
  return ok(res, await TryOnAsset.findById(asset._id).lean());
}

export async function deleteAsset(req, res) {
  const asset = await TryOnAsset.findByIdAndDelete(req.params.id);
  if (!asset) throw AppError.notFound('That garment image no longer exists.');
  if (asset.isDefault) {
    const next = await TryOnAsset.findOne({ style: asset.style }).sort({ createdAt: 1 });
    if (next) await TryOnAsset.updateOne({ _id: next._id }, { isDefault: true });
  }
  return ok(res, { deleted: true });
}

/** Signed upload for catalogue images (public). */
export async function uploadSignature(req, res) {
  return ok(res, storage.uploadParams({ folder: `catalogue/${req.body.folder}`, private: false }));
}

/* ─────────────────────── Try-on analytics ─────────────────────── */

export async function tryOnStats(req, res) {
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const match = { $match: { createdAt: { $gte: since } } };

  const [totals] = await TryOnJob.aggregate([
    match,
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        succeeded: { $sum: { $cond: [{ $eq: ['$status', 'succeeded'] }, 1, 0] } },
        failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
        avgMs: { $avg: { $cond: [{ $eq: ['$status', 'succeeded'] }, '$durationMs', null] } },
        rated: { $sum: { $cond: [{ $in: ['$rating', [1, -1]] }, 1, 0] } },
        thumbsUp: { $sum: { $cond: [{ $eq: ['$rating', 1] }, 1, 0] } },
        carted: { $sum: { $cond: ['$convertedToCart', 1, 0] } },
        ordered: { $sum: { $cond: ['$convertedToOrder', 1, 0] } },
        guests: { $sum: { $cond: [{ $ifNull: ['$user', false] }, 0, 1] } },
      },
    },
  ]);

  const perDay = await TryOnJob.aggregate([
    match,
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Africa/Lagos' } },
        total: { $sum: 1 },
        succeeded: { $sum: { $cond: [{ $eq: ['$status', 'succeeded'] }, 1, 0] } },
        failed: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const topStyles = await TryOnJob.aggregate([
    match,
    { $group: { _id: '$garment.style', tries: { $sum: 1 }, carted: { $sum: { $cond: ['$convertedToCart', 1, 0] } } } },
    { $sort: { tries: -1 } },
    { $limit: 6 },
    { $lookup: { from: 'styles', localField: '_id', foreignField: '_id', as: 'style' } },
    { $project: { tries: 1, carted: 1, name: { $first: '$style.name' }, slug: { $first: '$style.slug' } } },
  ]);

  const failures = await TryOnJob.aggregate([match, { $match: { status: 'failed' } }, { $group: { _id: '$error.code', count: { $sum: 1 } } }, { $sort: { count: -1 } }]);

  // Fill gaps so the chart has one point per day.
  const map = new Map(perDay.map((d) => [d._id, d]));
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = new Date(Date.now() + 3600_000 - i * 86_400_000).toISOString().slice(0, 10);
    const d = map.get(key);
    series.push({ date: key, total: d?.total || 0, succeeded: d?.succeeded || 0, failed: d?.failed || 0 });
  }

  const t = totals || { total: 0, succeeded: 0, failed: 0, avgMs: null, rated: 0, thumbsUp: 0, carted: 0, ordered: 0, guests: 0 };
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return ok(res, {
    days,
    total: t.total,
    succeeded: t.succeeded,
    failed: t.failed,
    guests: t.guests,
    successRate: pct(t.succeeded, t.succeeded + t.failed),
    avgSeconds: t.avgMs ? Math.round(t.avgMs / 100) / 10 : null,
    thumbsUpRate: pct(t.thumbsUp, t.rated),
    rated: t.rated,
    cartRate: pct(t.carted, t.succeeded),
    orderRate: pct(t.ordered, t.succeeded),
    series,
    topStyles: topStyles.map((s) => ({ id: String(s._id), name: s.name || 'Deleted style', slug: s.slug, tries: s.tries, carted: s.carted })),
    failures: failures.map((f) => ({ code: f._id || 'FAILED', count: f.count })),
  });
}
