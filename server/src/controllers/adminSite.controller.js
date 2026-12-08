/**
 * Admin (admin role only): settings, site content (journal, testimonials, FAQ,
 * contact messages), business analytics and email previews.
 */
import slugify from 'slugify';
import { settingSchemas, SETTING_KEYS } from '@northwear/shared/schemas';
import { ORDER_STATUS, APPLICATION_STAGES } from '@northwear/shared/constants';
import env from '../config/env.js';
import { BlogPost, Testimonial, FAQ, ContactMessage, Payment, Order, Enrollment, Application, User } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { paginate, escapeRegex } from '../utils/paginate.js';
import { setSetting } from '../services/settings.js';
import { readSetting, SETTING_DESCRIPTIONS } from '../services/siteSettings.js';
import { postCard } from './content.controller.js';
import { sendEmail } from '../services/email/mailer.js';
import * as templates from '../services/email/templates.js';
import { EMAIL_SAMPLES } from '../services/email/samples.js';

/* ───────────────────────── Settings ───────────────────────── */

export async function getSettings(_req, res) {
  const entries = await Promise.all(SETTING_KEYS.map(async (k) => [k, await readSetting(k)]));
  return ok(res, Object.fromEntries(entries));
}

export async function saveSetting(req, res) {
  const { key } = req.params;
  const schema = settingSchemas[key];
  if (!schema) throw AppError.notFound('Unknown setting.');
  // Same rules as the admin form; a ZodError becomes a 422 with per-field messages.
  let value = schema.parse(req.body.value);
  if (key === 'hours') value = [...value].sort((a, b) => a.day - b.day);
  await setSetting(key, value, SETTING_DESCRIPTIONS[key]);
  return ok(res, { key, value });
}

/* ───────────────────────── Journal ───────────────────────── */

/** A slug nobody else uses: "a-title", then "a-title-2"… */
async function freeSlug(title, exceptId) {
  const base = slugify(title, { lower: true, strict: true }).slice(0, 80) || 'story';
  for (let n = 1; n < 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const taken = await BlogPost.exists({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).setOptions({ withDeleted: true });
    if (!taken) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

const postAdminView = (p) => ({ ...postCard(p), body: p.body, published: !!p.published, updatedAt: p.updatedAt, createdAt: p.createdAt });

export async function listPosts(req, res) {
  const { page, limit, sort, q, status } = req.query;
  const filter = {};
  if (q) filter.title = new RegExp(escapeRegex(q), 'i');
  if (status === 'published') filter.published = true;
  if (status === 'draft') filter.published = false;
  const { items, meta } = await paginate(BlogPost, { filter, page, limit, sort, sortable: ['title', 'publishedAt', 'updatedAt'], defaultSort: '-updatedAt', populate: { path: 'author', select: 'name' } });
  return ok(res, items.map(postAdminView), meta);
}

export async function getPost(req, res) {
  const p = await BlogPost.findById(req.params.id).populate('author', 'name').lean();
  if (!p) throw AppError.notFound('We couldn’t find that story.');
  return ok(res, postAdminView(p));
}

export async function createPost(req, res) {
  const p = await BlogPost.create({ ...req.body, slug: await freeSlug(req.body.title), author: req.user._id });
  return created(res, postAdminView(await p.populate('author', 'name')));
}

export async function updatePost(req, res) {
  const p = await BlogPost.findById(req.params.id);
  if (!p) throw AppError.notFound('We couldn’t find that story.');
  // The address stays the same once it's live, so shared links keep working.
  if (!p.published && !p.publishedAt && req.body.title !== p.title) p.slug = await freeSlug(req.body.title, p._id);
  Object.assign(p, req.body);
  await p.save();
  return ok(res, postAdminView(await p.populate('author', 'name')));
}

export async function removePost(req, res) {
  const p = await BlogPost.findById(req.params.id);
  if (!p) throw AppError.notFound();
  await p.softDelete();
  return ok(res, { id: String(p._id) });
}

/* ───────────────────── Testimonials and FAQ ───────────────────── */

function orderedCrud(Model, view, notFound) {
  return {
    async list(_req, res) {
      return ok(res, (await Model.find({}).sort({ order: 1, createdAt: 1 }).lean()).map(view));
    },
    async create(req, res) {
      const last = await Model.findOne({}).sort({ order: -1 }).lean();
      const doc = await Model.create({ ...req.body, order: (last?.order ?? 0) + 1 });
      return created(res, view(doc.toObject()));
    },
    async update(req, res) {
      const doc = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true }).lean();
      if (!doc) throw AppError.notFound(notFound);
      return ok(res, view(doc));
    },
    async remove(req, res) {
      const doc = await Model.findByIdAndDelete(req.params.id).lean();
      if (!doc) throw AppError.notFound(notFound);
      return ok(res, { id: String(doc._id) });
    },
    /** Saves a new order in one go (drag to reorder in the admin). */
    async reorder(req, res) {
      const { ids } = req.body;
      await Model.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: i + 1 } } } })));
      return ok(res, (await Model.find({}).sort({ order: 1, createdAt: 1 }).lean()).map(view));
    },
  };
}

export const testimonials = orderedCrud(
  Testimonial,
  (t) => ({ id: String(t._id), name: t.name, context: t.context || '', quote: t.quote, rating: t.rating || 5, published: t.published !== false, order: t.order }),
  'We couldn’t find that testimonial.'
);

export const faqs = orderedCrud(
  FAQ,
  (f) => ({ id: String(f._id), question: f.question, answer: f.answer, topic: f.topic, published: f.published !== false, order: f.order }),
  'We couldn’t find that question.'
);

/* ───────────────────────── Messages ───────────────────────── */

const messageView = (m) => ({
  id: String(m._id),
  name: m.name,
  email: m.email,
  phone: m.phone || null,
  topic: m.topic,
  message: m.message,
  status: m.status,
  createdAt: m.createdAt,
  handledAt: m.handledAt || null,
  handledBy: m.handledBy?.name || null,
  account: m.user ? String(m.user) : null,
});

export async function listMessages(req, res) {
  const { page, limit, q, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  else filter.status = { $ne: 'archived' };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { message: rx }];
  }
  const [{ items, meta }, unread] = await Promise.all([
    paginate(ContactMessage, { filter, page, limit, populate: { path: 'handledBy', select: 'name' } }),
    ContactMessage.countDocuments({ status: 'new' }),
  ]);
  return ok(res, items.map(messageView), { ...meta, unread });
}

export async function updateMessage(req, res) {
  const m = await ContactMessage.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status, ...(req.body.status === 'new' ? { handledAt: null, handledBy: null } : { handledAt: new Date(), handledBy: req.user._id }) },
    { new: true }
  )
    .populate('handledBy', 'name')
    .lean();
  if (!m) throw AppError.notFound('We couldn’t find that message.');
  return ok(res, messageView(m));
}

/* ───────────────────────── Analytics ───────────────────────── */

const DAY = 86_400_000;
const WAT = 3_600_000; // Kano is UTC+1 all year

/** Lagos calendar day "YYYY-MM-DD" for a moment. */
const lagosDay = (d) => new Date(new Date(d).getTime() + WAT).toISOString().slice(0, 10);

/**
 * The buckets for a period, oldest first: days for 7 and 30 days, Monday weeks
 * for 90 days, calendar months for 12 months. Each has a key, a label and the
 * Lagos days it covers.
 */
export function periodBuckets(period, now = new Date()) {
  const today = new Date(`${lagosDay(now)}T00:00:00Z`); // Lagos date as a UTC midnight, for date maths
  const fmtDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fmtMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const iso = (d) => d.toISOString().slice(0, 10);
  if (period === '7d' || period === '30d') {
    const n = period === '7d' ? 7 : 30;
    return Array.from({ length: n }, (_, i) => {
      const d = new Date(today.getTime() - (n - 1 - i) * DAY);
      return { key: iso(d), label: fmtDay.format(d), from: iso(d), to: iso(d) };
    });
  }
  if (period === '90d') {
    const monday = new Date(today.getTime() - ((today.getUTCDay() + 6) % 7) * DAY);
    return Array.from({ length: 13 }, (_, i) => {
      const start = new Date(monday.getTime() - (12 - i) * 7 * DAY);
      const end = new Date(start.getTime() + 6 * DAY);
      return { key: iso(start), label: fmtDay.format(start), from: iso(start), to: iso(end) };
    });
  }
  return Array.from({ length: 12 }, (_, i) => {
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (11 - i), 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
    return { key: iso(start).slice(0, 7), label: fmtMonth.format(start), from: iso(start), to: iso(end) };
  });
}

/** Lagos day string → UTC instant of its midnight. */
const dayStart = (day) => new Date(new Date(`${day}T00:00:00Z`).getTime() - WAT);

export async function analytics(req, res) {
  const buckets = periodBuckets(req.query.period);
  const from = dayStart(buckets[0].from);
  const to = new Date(dayStart(buckets.at(-1).to).getTime() + DAY);
  const span = to.getTime() - from.getTime();
  const prevFrom = new Date(from.getTime() - span);
  const dayKey = { $dateToString: { format: '%Y-%m-%d', date: '$paidAt', timezone: 'Africa/Lagos' } };

  const [revenueByDay, prevRevenue, orders, prevOrders, topStyles, openByStage, enrolments, prevEnrolments, applications, pipeline, newCustomers] = await Promise.all([
    Payment.aggregate([
      { $match: { status: 'success', paidAt: { $gte: from, $lt: to } } },
      { $group: { _id: { day: dayKey, purpose: '$purpose' }, amount: { $sum: '$amount' }, n: { $sum: 1 } } },
    ]),
    Payment.aggregate([{ $match: { status: 'success', paidAt: { $gte: prevFrom, $lt: from } } }, { $group: { _id: null, amount: { $sum: '$amount' } } }]),
    Order.aggregate([{ $match: { createdAt: { $gte: from, $lt: to }, status: { $ne: 'cancelled' } } }, { $group: { _id: null, n: { $sum: 1 }, value: { $sum: '$total' } } }]),
    Order.countDocuments({ createdAt: { $gte: prevFrom, $lt: from }, status: { $ne: 'cancelled' } }),
    Order.aggregate([
      { $match: { createdAt: { $gte: from, $lt: to }, status: { $ne: 'cancelled' } } },
      { $unwind: '$items' },
      // Best sellers across both kinds: a garment's style, or a Market product.
      { $group: { _id: { $ifNull: ['$items.styleName', '$items.productName'] }, qty: { $sum: { $ifNull: ['$items.qty', 1] } }, value: { $sum: '$items.lineTotal' } } },
      { $sort: { value: -1 } },
      { $limit: 5 },
    ]),
    Order.aggregate([{ $match: { status: { $nin: ['delivered', 'cancelled'] } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Enrollment.countDocuments({ status: { $in: ['active', 'completed'] }, createdAt: { $gte: from, $lt: to } }),
    Enrollment.countDocuments({ status: { $in: ['active', 'completed'] }, createdAt: { $gte: prevFrom, $lt: from } }),
    Application.countDocuments({ createdAt: { $gte: from, $lt: to } }),
    Application.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    User.countDocuments({ roles: 'customer', createdAt: { $gte: from, $lt: to } }),
  ]);

  // Revenue per bucket, split by where it came from.
  const byKey = new Map(buckets.map((b) => [b.key, { key: b.key, label: b.label, from: b.from, to: b.to, orders: 0, academy: 0, tryOn: 0 }]));
  const field = { order: 'orders', enrolment: 'academy', tryon_credits: 'tryOn' };
  for (const r of revenueByDay) {
    const b = buckets.find((x) => r._id.day >= x.from && r._id.day <= x.to);
    if (b && field[r._id.purpose]) byKey.get(b.key)[field[r._id.purpose]] += r.amount;
  }
  const series = [...byKey.values()].map((b) => ({ ...b, total: b.orders + b.academy + b.tryOn }));
  const total = series.reduce((s, b) => s + b.total, 0);
  const sum = (k) => series.reduce((s, b) => s + b[k], 0);

  const stageCounts = Object.fromEntries(openByStage.map((s) => [s._id, s.n]));
  const pipelineCounts = Object.fromEntries(pipeline.map((s) => [s._id, s.n]));

  return ok(res, {
    period: req.query.period,
    range: { from: buckets[0].from, to: buckets.at(-1).to },
    revenue: {
      total,
      previous: prevRevenue[0]?.amount || 0,
      bySource: { orders: sum('orders'), academy: sum('academy'), tryOn: sum('tryOn') },
      series,
    },
    orders: {
      count: orders[0]?.n || 0,
      previous: prevOrders,
      value: orders[0]?.value || 0,
      average: orders[0]?.n ? Math.round(orders[0].value / orders[0].n) : 0,
      topStyles: topStyles.filter((s) => s._id).map((s) => ({ name: s._id, qty: s.qty, value: s.value })),
      openByStage: ORDER_STATUS.values.filter((s) => !['delivered', 'cancelled'].includes(s)).map((s) => ({ status: s, count: stageCounts[s] || 0 })),
    },
    academy: { enrolments, previous: prevEnrolments },
    careers: { applications, pipeline: APPLICATION_STAGES.map((s) => ({ status: s, count: pipelineCounts[s] || 0 })) },
    customers: { new: newCustomers },
  });
}

/* ───────────────────────── Email previews ───────────────────────── */

export async function listEmails(_req, res) {
  return ok(
    res,
    Object.entries(EMAIL_SAMPLES).map(([name, s]) => ({ name, label: s.label, group: s.group, when: s.when, subject: templates[name](s.data).subject }))
  );
}

export async function previewEmail(req, res) {
  const sample = EMAIL_SAMPLES[req.params.name];
  if (!sample || !templates[req.params.name]) throw AppError.notFound('No such email.');
  const { subject, html, text } = templates[req.params.name](sample.data);
  return ok(res, { name: req.params.name, label: sample.label, subject, html, text });
}

export async function sendTestEmail(req, res) {
  const sample = EMAIL_SAMPLES[req.params.name];
  if (!sample || !templates[req.params.name]) throw AppError.notFound('No such email.');
  const to = req.body.to || req.user.email;
  await sendEmail(to, req.params.name, sample.data);
  return ok(res, { to, sent: !!env.SMTP_HOST });
}
