/** The customer's own things: measurement profiles, wishlist, saved designs, autosaved drafts. */
import { computeStylePrice, sanitizeSelections, defaultSelections } from '@northwear/shared/pricing';
import { measurementWarnings } from '@northwear/shared/measurements';
import { MeasurementProfile, Cart, User, Style, SavedDesign, Draft } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { priceLine, STYLE_FIELDS } from '../services/orders/pricing.js';

/* ─────────────────────── Measurements ─────────────────────── */
const MAX_PROFILES = 12;

export const profileView = (p) => ({
  id: String(p._id),
  label: p.label,
  unit: p.unit,
  gender: p.gender,
  values: p.values || {},
  source: p.source,
  notes: p.notes || null,
  isDefault: !!p.isDefault,
  updatedAt: p.updatedAt,
  createdAt: p.createdAt,
  warnings: measurementWarnings(p.values || {}, p.unit),
});

const listProfiles = (userId) => MeasurementProfile.find({ user: userId }).sort({ isDefault: -1, updatedAt: -1 }).lean();

export async function listMeasurements(req, res) {
  return ok(res, (await listProfiles(req.user._id)).map(profileView));
}

async function makeDefault(userId, id) {
  await MeasurementProfile.updateMany({ user: userId, _id: { $ne: id } }, { isDefault: false });
  await MeasurementProfile.updateOne({ _id: id, user: userId }, { isDefault: true });
}

export async function createMeasurement(req, res) {
  const count = await MeasurementProfile.countDocuments({ user: req.user._id });
  if (count >= MAX_PROFILES) throw AppError.badRequest(`You can keep up to ${MAX_PROFILES} profiles. Delete one you no longer need first.`);
  const { isDefault, ...data } = req.body;
  const p = await MeasurementProfile.create({ ...data, user: req.user._id, source: 'self' });
  if (isDefault || count === 0) await makeDefault(req.user._id, p._id);
  return created(res, profileView(await MeasurementProfile.findById(p._id).lean()));
}

export async function updateMeasurement(req, res) {
  const p = await MeasurementProfile.findOne({ _id: req.params.id, user: req.user._id });
  if (!p) throw AppError.notFound('We couldn’t find that profile.');
  const { isDefault, ...data } = req.body;
  p.set({ ...data, values: data.values });
  await p.save();
  if (isDefault) await makeDefault(req.user._id, p._id);
  return ok(res, profileView(await MeasurementProfile.findById(p._id).lean()));
}

export async function setDefaultMeasurement(req, res) {
  if (!(await MeasurementProfile.exists({ _id: req.params.id, user: req.user._id }))) throw AppError.notFound('We couldn’t find that profile.');
  await makeDefault(req.user._id, req.params.id);
  return ok(res, (await listProfiles(req.user._id)).map(profileView));
}

export async function deleteMeasurement(req, res) {
  const p = await MeasurementProfile.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!p) throw AppError.notFound('We couldn’t find that profile.');
  // Orders keep their own snapshot; only the bag points at live profiles.
  await Cart.updateOne({ user: req.user._id }, { $unset: { 'items.$[i].measurementProfile': '' } }, { arrayFilters: [{ 'i.measurementProfile': p._id }] });
  if (p.isDefault) {
    const next = await MeasurementProfile.findOne({ user: req.user._id }).sort({ updatedAt: -1 });
    if (next) await makeDefault(req.user._id, next._id);
  }
  return ok(res, (await listProfiles(req.user._id)).map(profileView));
}

/* ───────────────────────── Wishlist ───────────────────────── */
const CARD_FIELDS = 'name slug images basePrice category gender tryOnEnabled turnaroundDays published';
const cardView = (s) => ({
  id: String(s._id),
  name: s.name,
  slug: s.slug,
  image: s.images?.[0] || null,
  images: (s.images || []).slice(0, 2),
  basePrice: s.basePrice,
  category: s.category,
  gender: s.gender,
  tryOnEnabled: s.tryOnEnabled,
  turnaroundDays: s.turnaroundDays,
});

async function wishlistView(userId) {
  const u = await User.findById(userId, 'wishlist').populate({ path: 'wishlist', select: CARD_FIELDS, match: { published: true } }).lean();
  const styles = (u?.wishlist || []).filter(Boolean).reverse();
  return { ids: styles.map((s) => String(s._id)), items: styles.map(cardView) };
}

export async function getWishlist(req, res) {
  return ok(res, await wishlistView(req.user._id));
}

export async function addToWishlist(req, res) {
  if (!(await Style.exists({ _id: req.params.styleId, published: true }))) throw AppError.notFound('That style is no longer available.');
  await User.updateOne({ _id: req.user._id }, [
    { $set: { wishlist: { $concatArrays: [{ $filter: { input: { $ifNull: ['$wishlist', []] }, cond: { $ne: ['$$this', { $toObjectId: req.params.styleId }] } } }, [{ $toObjectId: req.params.styleId }]] } } },
  ]);
  return ok(res, await wishlistView(req.user._id));
}

export async function removeFromWishlist(req, res) {
  await User.updateOne({ _id: req.user._id }, { $pull: { wishlist: req.params.styleId } });
  return ok(res, await wishlistView(req.user._id));
}

/** Guests keep a wishlist in localStorage; it joins the account when they sign in. */
export async function mergeWishlist(req, res) {
  const ids = (await Style.find({ _id: { $in: req.body.styles }, published: true }, '_id').lean()).map((s) => s._id);
  if (ids.length) await User.updateOne({ _id: req.user._id }, { $addToSet: { wishlist: { $each: ids } } });
  return ok(res, await wishlistView(req.user._id));
}

/* ─────────────────────── Saved designs ────────────────────── */
const MAX_DESIGNS = 50;

function designView(d) {
  const style = d.style && typeof d.style === 'object' ? d.style : null;
  const fabric = d.fabric && typeof d.fabric === 'object' ? d.fabric : null;
  const selections = style ? { ...defaultSelections(style), ...sanitizeSelections(style, d.selections) } : d.selections;
  return {
    id: String(d._id),
    name: d.name || style?.name || 'Saved design',
    available: !!style?.published,
    style: style ? { id: String(style._id), name: style.name, slug: style.slug, image: style.images?.[0] || null, category: style.category } : null,
    fabric: fabric ? { id: String(fabric._id), name: fabric.name, hex: fabric.hex, pattern: fabric.pattern, swatch: fabric.swatch?.url || null } : null,
    selections,
    monogram: d.monogram || null,
    price: style ? computeStylePrice(style, selections) : null,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}
const DESIGN_POPULATE = [
  { path: 'style', select: STYLE_FIELDS },
  { path: 'fabric', select: 'name hex pattern swatch' },
];

export async function listDesigns(req, res) {
  const docs = await SavedDesign.find({ user: req.user._id }).sort({ updatedAt: -1 }).populate(DESIGN_POPULATE).lean();
  return ok(res, docs.map(designView));
}

export async function createDesign(req, res) {
  if ((await SavedDesign.countDocuments({ user: req.user._id })) >= MAX_DESIGNS)
    throw AppError.badRequest(`You can keep up to ${MAX_DESIGNS} saved designs. Delete an old one first.`);
  const style = await Style.findById(req.body.style, STYLE_FIELDS).lean();
  const line = priceLine({ style, fabric: req.body.fabric, selections: req.body.selections, monogram: req.body.monogram });
  const doc = await SavedDesign.create({ user: req.user._id, style: style._id, fabric: line.fabric, selections: line.selections, monogram: line.monogram, name: req.body.name, previewUrl: style.images?.[0]?.url });
  return created(res, designView(await SavedDesign.findById(doc._id).populate(DESIGN_POPULATE).lean()));
}

export async function updateDesign(req, res) {
  const d = await SavedDesign.findOne({ _id: req.params.id, user: req.user._id });
  if (!d) throw AppError.notFound('We couldn’t find that design.');
  const style = await Style.findById(req.body.style || d.style, STYLE_FIELDS).lean();
  const line = priceLine({ style, fabric: req.body.fabric ?? d.fabric, selections: req.body.selections ?? d.selections, monogram: req.body.monogram ?? d.monogram });
  d.set({ fabric: line.fabric, selections: line.selections, monogram: line.monogram, name: req.body.name ?? d.name });
  d.markModified('selections');
  await d.save();
  return ok(res, designView(await SavedDesign.findById(d._id).populate(DESIGN_POPULATE).lean()));
}

export async function deleteDesign(req, res) {
  const d = await SavedDesign.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!d) throw AppError.notFound('We couldn’t find that design.');
  return ok(res, { id: req.params.id });
}

/* ───────────────────────── Drafts ─────────────────────────── */
export async function getDraft(req, res) {
  const d = await Draft.findOne({ user: req.user._id, key: req.params.key }).lean();
  return ok(res, d ? { data: d.data, savedAt: d.updatedAt } : null);
}

export async function saveDraft(req, res) {
  const d = await Draft.findOneAndUpdate({ user: req.user._id, key: req.params.key }, { $set: { data: req.body.data } }, { upsert: true, new: true }).lean();
  return ok(res, { savedAt: d.updatedAt });
}

export async function deleteDraft(req, res) {
  await Draft.deleteOne({ user: req.user._id, key: req.params.key });
  return ok(res, { deleted: true });
}
