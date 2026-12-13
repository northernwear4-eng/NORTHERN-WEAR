import { STYLE_CATEGORIES, STYLE_CATEGORY_LABELS, GENDERS, OCCASIONS, OCCASION_LABELS } from '@northwear/shared/constants';
import { Style, Fabric, Collection, TryOnAsset } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { escapeRegex } from '../utils/paginate.js';

const CARD_FIELDS = 'name slug category gender occasions basePrice turnaroundDays images tryOnEnabled featured allowedFabrics createdAt';
const FABRIC_CARD = 'name slug material colourFamily hex pattern pricePerYard images swatch origin weight stock';
const SORTS = {
  featured: { featured: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  price_asc: { basePrice: 1, name: 1 },
  price_desc: { basePrice: -1, name: 1 },
};

const list = (v) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : []);

const toCard = (s) => ({
  id: String(s._id),
  name: s.name,
  slug: s.slug,
  category: s.category,
  gender: s.gender,
  occasions: s.occasions,
  basePrice: s.basePrice,
  turnaroundDays: s.turnaroundDays,
  images: (s.images || []).slice(0, 2),
  tryOnEnabled: s.tryOnEnabled,
  featured: s.featured,
  fabricCount: s.allowedFabrics?.length || 0,
});

async function styleFilter(query) {
  const filter = { published: true };
  const cats = list(query.category).filter((c) => STYLE_CATEGORIES.values.includes(c));
  if (cats.length) filter.category = { $in: cats };
  const genders = list(query.gender).filter((g) => GENDERS.values.includes(g));
  if (genders.length) filter.gender = { $in: genders };
  const occasions = list(query.occasion).filter((o) => OCCASIONS.includes(o));
  if (occasions.length) filter.occasions = { $in: occasions };
  if (query.minPrice != null || query.maxPrice != null) {
    filter.basePrice = {};
    if (query.minPrice != null) filter.basePrice.$gte = query.minPrice;
    if (query.maxPrice != null) filter.basePrice.$lte = query.maxPrice;
  }
  if (query.tryOn === 'true') filter.tryOnEnabled = true;
  if (query.q) {
    const rx = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { category: rx }];
  }
  if (query.collection) {
    const col = await Collection.findOne({ slug: query.collection, published: true }, 'styles').lean();
    filter._id = { $in: col?.styles || [] };
  }
  return filter;
}

export async function listStyles(req, res) {
  const { page, limit, sort } = req.query;
  const filter = await styleFilter(req.query);
  const [items, total] = await Promise.all([
    Style.find(filter, CARD_FIELDS).sort(SORTS[sort] || SORTS.featured).skip((page - 1) * limit).limit(limit).lean(),
    Style.countDocuments(filter),
  ]);
  const pages = Math.max(1, Math.ceil(total / limit));
  return ok(res, items.map(toCard), { page, limit, total, pages, hasMore: page < pages });
}

/** Options for the filter bar, with how many styles each one would show. */
export async function filters(_req, res) {
  const [cats, genders, occasions, price] = await Promise.all([
    Style.aggregate([{ $match: { published: true } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
    Style.aggregate([{ $match: { published: true } }, { $group: { _id: '$gender', count: { $sum: 1 } } }]),
    Style.aggregate([{ $match: { published: true } }, { $unwind: '$occasions' }, { $group: { _id: '$occasions', count: { $sum: 1 } } }]),
    Style.aggregate([{ $match: { published: true } }, { $group: { _id: null, min: { $min: '$basePrice' }, max: { $max: '$basePrice' } } }]),
  ]);
  const byKey = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  const c = byKey(cats);
  const g = byKey(genders);
  const o = byKey(occasions);
  return ok(res, {
    categories: STYLE_CATEGORIES.values.filter((k) => c[k]).map((k) => ({ value: k, label: STYLE_CATEGORY_LABELS[k] || k, count: c[k] })),
    genders: GENDERS.values.filter((k) => g[k]).map((k) => ({ value: k, count: g[k] })),
    occasions: OCCASIONS.filter((k) => o[k]).map((k) => ({ value: k, label: OCCASION_LABELS[k], count: o[k] })),
    price: { min: price[0]?.min ?? 0, max: price[0]?.max ?? 0 },
  });
}

export async function getStyle(req, res) {
  const style = await Style.findOne({ slug: req.params.slug, published: true })
    .populate({ path: 'allowedFabrics', match: { published: true }, select: FABRIC_CARD })
    .lean();
  if (!style) throw AppError.notFound("We couldn't find that style. It may have been retired.");

  const [assets, related, collections] = await Promise.all([
    TryOnAsset.find({ style: style._id }, 'fabric isDefault category').lean(),
    Style.find({ _id: { $ne: style._id }, published: true, $or: [{ category: style.category }, { gender: style.gender }] }, CARD_FIELDS)
      .sort({ featured: -1, createdAt: -1 })
      .limit(8)
      .lean(),
    Collection.find({ styles: style._id, published: true }, 'name slug').lean(),
  ]);
  // Same category first, then same gender.
  related.sort((a, b) => (b.category === style.category) - (a.category === style.category));

  return ok(res, {
    ...style,
    id: String(style._id),
    // Like the fabric library: say whether each is in the workshop, never how many yards.
    allowedFabrics: (style.allowedFabrics || []).map(({ stock, ...f }) => ({ ...f, inStock: stock > 0 })),
    defaultFabric: style.defaultFabric ? String(style.defaultFabric) : null,
    tryOn: {
      available: style.tryOnEnabled && assets.length > 0,
      exactFabrics: assets.filter((a) => a.fabric).map((a) => String(a.fabric)),
    },
    collections,
    related: related.slice(0, 4).map(toCard),
  });
}

export async function listCollections(_req, res) {
  const items = await Collection.find({ published: true }).sort({ order: 1, createdAt: 1 }).lean();
  const live = await Style.find({ published: true }, '_id').lean();
  const liveIds = new Set(live.map((s) => String(s._id)));
  return ok(
    res,
    items.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug, description: c.description, coverImage: c.coverImage, styleCount: c.styles.filter((s) => liveIds.has(String(s))).length }))
  );
}

export async function getCollection(req, res) {
  const col = await Collection.findOne({ slug: req.params.slug, published: true }).lean();
  if (!col) throw AppError.notFound("We couldn't find that collection.");
  return ok(res, { id: String(col._id), name: col.name, slug: col.slug, description: col.description, coverImage: col.coverImage, styleCount: col.styles.length });
}

export async function listFabrics(req, res) {
  const filter = { published: true };
  const materials = list(req.query.material);
  if (materials.length) filter.material = { $in: materials };
  const colours = list(req.query.colour);
  if (colours.length) filter.colourFamily = { $in: colours };
  const patterns = list(req.query.pattern);
  if (patterns.length) filter.pattern = { $in: patterns };
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { material: rx }, { colourFamily: rx }, { origin: rx }];
  }
  if (req.query.style) {
    const style = await Style.findOne({ slug: req.query.style, published: true }, 'allowedFabrics').lean();
    filter._id = { $in: style?.allowedFabrics || [] };
  }
  const [items, all] = await Promise.all([Fabric.find(filter, FABRIC_CARD).sort({ material: 1, name: 1 }).lean(), Fabric.find({ published: true }, 'material colourFamily pattern').lean()]);
  const facet = (key) => [...new Set(all.map((f) => f[key]).filter(Boolean))].sort();
  return ok(
    res,
    items.map((f) => ({ ...f, id: String(f._id), inStock: f.stock > 0, stock: undefined })),
    { facets: { materials: facet('material'), colours: facet('colourFamily'), patterns: facet('pattern') } }
  );
}

export async function getFabric(req, res) {
  const fabric = await Fabric.findOne({ slug: req.params.slug, published: true }, `${FABRIC_CARD} description`).lean();
  if (!fabric) throw AppError.notFound("We couldn't find that fabric.");
  const styles = await Style.find({ allowedFabrics: fabric._id, published: true }, CARD_FIELDS).sort({ featured: -1 }).limit(12).lean();
  return ok(res, { ...fabric, id: String(fabric._id), inStock: fabric.stock > 0, stock: undefined, styles: styles.map(toCard) });
}
