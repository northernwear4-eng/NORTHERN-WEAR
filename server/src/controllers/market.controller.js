/** The Market, as shoppers see it: categories, a filterable grid and product pages. */
import { sewingFor } from '@northwear/shared/pricing';
import { STYLE_CATEGORY_LABELS } from '@northwear/shared/constants';
import { MarketCategory, Product, Style } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { escapeRegex } from '../utils/paginate.js';
import { PRODUCT_FIELDS, productView } from '../services/market/index.js';

const SORTS = {
  featured: { featured: -1, soldCount: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  price_asc: { price: 1, createdAt: -1 },
  price_desc: { price: -1, createdAt: -1 },
  popular: { soldCount: -1, createdAt: -1 },
};

const categoryView = (c, count) => ({ id: String(c._id), name: c.name, slug: c.slug, description: c.description || '', image: c.image || null, defaultUnit: c.defaultUnit, count });

/** Published categories that have something in them, in the shop's order. */
export async function categories(_req, res) {
  const [cats, counts] = await Promise.all([
    MarketCategory.find({ published: true }).sort({ order: 1, name: 1 }).lean(),
    Product.aggregate([{ $match: { published: true } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return ok(res, cats.map((c) => categoryView(c, byId.get(String(c._id)) || 0)).filter((c) => c.count > 0));
}

export async function products(req, res) {
  const { category, q, min, max, inStock, featured, sort, page, limit } = req.query;
  const filter = { published: true };
  let cat = null;
  if (category) {
    cat = await MarketCategory.findOne({ slug: category, published: true }).lean();
    if (!cat) return ok(res, [], { page, limit, total: 0, pages: 1, category: null });
    filter.category = cat._id;
  }
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { summary: rx }, { tags: rx }];
  }
  if (min !== undefined || max !== undefined) filter.price = { ...(min !== undefined ? { $gte: min } : {}), ...(max !== undefined ? { $lte: max } : {}) };
  if (featured) filter.featured = true;
  if (inStock) filter.$and = [{ $or: [{ stock: { $gt: 0 } }, { 'variants.stock': { $gt: 0 } }] }];

  const [items, total] = await Promise.all([
    Product.find(filter, PRODUCT_FIELDS)
      .populate('category', 'name slug')
      .sort(SORTS[sort] || SORTS.featured)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);
  return ok(
    res,
    items.map((p) => productView(p)),
    { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), category: cat ? categoryView(cat, total) : null }
  );
}

export async function product(req, res) {
  const p = await Product.findOne({ slug: req.params.slug, published: true }).populate('category', 'name slug published').lean();
  if (!p) throw AppError.notFound('We couldn’t find that product. It may have sold out for good.');
  // More from the same shelf, best sellers first.
  const related = await Product.find({ published: true, category: p.category?._id, _id: { $ne: p._id } }, PRODUCT_FIELDS)
    .populate('category', 'name slug')
    .sort({ soldCount: -1, createdAt: -1 })
    .limit(4)
    .lean();
  return ok(res, { ...productView(p, { full: true }), related: related.map((r) => productView(r)) });
}

/**
 * "Sew it for me": the styles we'll make up from Market cloth, with the sewing charge and
 * roughly how many yards each takes. Shown on cloth pages sold by the yard.
 */
export async function sewingStyles(_req, res) {
  const styles = await Style.find({ published: true }, 'name slug images category gender turnaroundDays sewingPrice featured').sort({ featured: -1, name: 1 }).lean();
  const offers = styles
    .map((s) => ({ s, offer: sewingFor(s) }))
    .filter(({ offer }) => offer)
    .map(({ s, offer }) => ({
      id: String(s._id),
      name: s.name,
      slug: s.slug,
      image: s.images?.[0] || null,
      category: s.category,
      categoryLabel: STYLE_CATEGORY_LABELS[s.category] || s.category,
      gender: s.gender,
      price: offer.price,
      yards: offer.yards,
      turnaroundDays: s.turnaroundDays || 14,
    }));
  return ok(res, offers);
}
