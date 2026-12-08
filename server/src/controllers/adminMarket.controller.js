/**
 * Running the Market (admin and staff): categories, products, photos and stock.
 * Photos upload straight to storage through /admin/catalogue/uploads/signature
 * with folder "market".
 */
import { LOW_STOCK_AT } from '@northwear/shared/constants';
import { MarketCategory, Product } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok, created } from '../utils/respond.js';
import { escapeRegex } from '../utils/paginate.js';

const duplicate = (label) => (err) => {
  if (err?.code === 11000) throw AppError.conflict(`Another ${label} already uses this web address.`, { slug: 'Already in use. Pick another.' });
  throw err;
};

const totalStock = (p) => (p.variants?.length ? p.variants.reduce((n, v) => n + (v.stock || 0), 0) : p.stock || 0);

/** A product as the team sees it in the list: with stock health and who touched it last. */
const adminView = (p) => {
  const stock = totalStock(p);
  return {
    ...p,
    id: String(p._id),
    totalStock: stock,
    stockState: stock <= 0 ? 'out' : stock <= LOW_STOCK_AT ? 'low' : 'ok',
  };
};

/* ─────────────────────── Categories ─────────────────────── */

export async function listCategories(_req, res) {
  const [cats, counts] = await Promise.all([
    MarketCategory.find({}).sort({ order: 1, name: 1 }).lean(),
    Product.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return ok(res, cats.map((c) => ({ ...c, id: String(c._id), productCount: byId.get(String(c._id)) || 0 })));
}

export async function createCategory(req, res) {
  const cat = await MarketCategory.create(req.body).catch(duplicate('category'));
  return created(res, cat);
}

export async function updateCategory(req, res) {
  const cat = await MarketCategory.findById(req.params.id);
  if (!cat) throw AppError.notFound('That category no longer exists.');
  for (const [k, v] of Object.entries(req.body)) if (v !== undefined) cat.set(k, v);
  await cat.save().catch(duplicate('category'));
  return ok(res, cat);
}

export async function removeCategory(req, res) {
  const cat = await MarketCategory.findById(req.params.id);
  if (!cat) throw AppError.notFound('That category no longer exists.');
  const n = await Product.countDocuments({ category: cat._id });
  if (n) throw AppError.conflict(`${cat.name} still has ${n} product${n === 1 ? '' : 's'}. Move them to another category, or hide the category instead.`);
  await cat.softDelete();
  return ok(res, { deleted: true });
}

/* ──────────────────────── Products ──────────────────────── */

export async function listProducts(req, res) {
  const { page, limit, q, category, status } = req.query;
  const filter = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { tags: rx }, { 'variants.sku': rx }];
  }
  if (category) filter.category = category;
  if (status === 'published') filter.published = true;
  if (status === 'hidden') filter.published = false;
  // Stock health is computed, so low/out filter in the pipeline after summing options.
  const stockStage = { $addFields: { totalStock: { $cond: [{ $gt: [{ $size: { $ifNull: ['$variants', []] } }, 0] }, { $sum: '$variants.stock' }, '$stock'] } } };
  const stockMatch = status === 'out' ? { totalStock: { $lte: 0 } } : status === 'low' ? { totalStock: { $gt: 0, $lte: LOW_STOCK_AT } } : null;

  const base = [{ $match: { ...filter, deletedAt: null } }, stockStage, ...(stockMatch ? [{ $match: stockMatch }] : [])];
  const [rows, [{ total = 0 } = {}], [health = {}]] = await Promise.all([
    Product.aggregate([...base, { $sort: { updatedAt: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit }]),
    Product.aggregate([...base, { $count: 'total' }]),
    // Across the whole Market, for the summary chips: what needs attention.
    Product.aggregate([
      { $match: { deletedAt: null } },
      stockStage,
      {
        $group: {
          _id: null,
          all: { $sum: 1 },
          published: { $sum: { $cond: ['$published', 1, 0] } },
          low: { $sum: { $cond: [{ $and: [{ $gt: ['$totalStock', 0] }, { $lte: ['$totalStock', LOW_STOCK_AT] }] }, 1, 0] } },
          out: { $sum: { $cond: [{ $lte: ['$totalStock', 0] }, 1, 0] } },
        },
      },
    ]),
  ]);
  await Product.populate(rows, [{ path: 'category', select: 'name slug' }, { path: 'updatedBy', select: 'name' }]);
  return ok(res, rows.map(adminView), { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), health: { all: health.all || 0, published: health.published || 0, low: health.low || 0, out: health.out || 0 } });
}

export async function getProduct(req, res) {
  const p = await Product.findById(req.params.id).populate('category', 'name slug').lean();
  if (!p) throw AppError.notFound('That product no longer exists.');
  return ok(res, adminView(p));
}

/** Keeps existing option ids (so bags and orders still point at the right size), adds new ones. */
function applyVariants(doc, variants) {
  const next = variants.map((v) => {
    const existing = v._id && doc.variants.id(v._id);
    return existing ? Object.assign(existing, { label: v.label, sku: v.sku, stock: v.stock, price: v.price ?? undefined }) : { label: v.label, sku: v.sku, stock: v.stock, price: v.price };
  });
  doc.variants = next;
}

export async function createProduct(req, res) {
  if (!(await MarketCategory.exists({ _id: req.body.category }))) throw AppError.badRequest('Choose a category.', { category: 'Choose a category' });
  const { variants, ...rest } = req.body;
  const doc = new Product({ ...rest, createdBy: req.user._id, updatedBy: req.user._id });
  applyVariants(doc, variants || []);
  await doc.save().catch(duplicate('product'));
  return created(res, adminView(doc.toObject()));
}

export async function updateProduct(req, res) {
  const doc = await Product.findById(req.params.id);
  if (!doc) throw AppError.notFound('That product no longer exists.');
  if (req.body.category && !(await MarketCategory.exists({ _id: req.body.category }))) throw AppError.badRequest('Choose a category.', { category: 'Choose a category' });
  const { variants, ...rest } = req.body;
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) doc.set(k, v);
  if (rest.compareAtPrice === undefined) doc.compareAtPrice = undefined;
  if (variants) applyVariants(doc, variants);
  doc.updatedBy = req.user._id;
  await doc.save().catch(duplicate('product'));
  return ok(res, adminView(doc.toObject()));
}

/** Quick publish/hide from the list. */
export async function setPublished(req, res) {
  const doc = await Product.findByIdAndUpdate(req.params.id, { published: !!req.body.published, updatedBy: req.user._id }, { new: true }).lean();
  if (!doc) throw AppError.notFound('That product no longer exists.');
  return ok(res, adminView(doc));
}

/** Stock count after a delivery or a stock-take: set a number, or add/remove some. */
export async function adjustStock(req, res) {
  const doc = await Product.findById(req.params.id);
  if (!doc) throw AppError.notFound('That product no longer exists.');
  const { variant, set, add } = req.body;
  const target = variant ? doc.variants.id(variant) : doc;
  if (variant && !target) throw AppError.badRequest('That option no longer exists.');
  if (!variant && doc.variants.length) throw AppError.badRequest('This product has options: change the stock of one option.');
  target.stock = Math.max(0, set !== undefined ? set : (target.stock || 0) + add);
  doc.updatedBy = req.user._id;
  await doc.save();
  return ok(res, adminView(doc.toObject()));
}

export async function removeProduct(req, res) {
  const doc = await Product.findById(req.params.id);
  if (!doc) throw AppError.notFound('That product no longer exists.');
  await doc.softDelete();
  return ok(res, { deleted: true });
}
