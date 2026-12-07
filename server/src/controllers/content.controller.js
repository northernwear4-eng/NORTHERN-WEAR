/**
 * Public content: site details, journal, testimonials, FAQ and the contact form.
 */
import { CONTACT_TOPIC_LABELS } from '@northwear/shared/constants';
import { hoursSentence } from '@northwear/shared/hours';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { Testimonial, FAQ, BlogPost, ContactMessage } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { sendEmail } from '../services/email/mailer.js';
import { publicSiteContent, readSetting } from '../services/siteSettings.js';

export async function siteInfo(_req, res) {
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600');
  return ok(res, await publicSiteContent());
}

export async function testimonials(_req, res) {
  const items = await Testimonial.find({ published: true }).sort('order').select('name context quote photoUrl rating').lean();
  res.set('Cache-Control', 'public, max-age=300');
  return ok(res, items);
}

export async function faqs(req, res) {
  const filter = { published: true };
  if (typeof req.query.topic === 'string') filter.topic = req.query.topic;
  const items = await FAQ.find(filter).sort('order').select('question answer topic').lean();
  res.set('Cache-Control', 'public, max-age=300');
  return ok(res, items);
}

/* ── Journal ── */

export const postCard = (p) => ({
  id: String(p._id),
  slug: p.slug,
  title: p.title,
  excerpt: p.excerpt,
  coverImage: p.coverImage,
  coverAlt: p.coverAlt || '',
  tags: p.tags || [],
  readMinutes: p.readMinutes || 1,
  publishedAt: p.publishedAt,
  author: p.author?.name ? { name: p.author.name } : null,
});

export async function listPosts(req, res) {
  const { tag, page, limit } = req.query;
  const filter = { published: true, ...(tag ? { tags: tag } : {}) };
  const [items, total, tags] = await Promise.all([
    BlogPost.find(filter).sort({ publishedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('author', 'name').lean(),
    BlogPost.countDocuments(filter),
    BlogPost.aggregate([{ $match: { published: true, deletedAt: null } }, { $unwind: '$tags' }, { $group: { _id: '$tags', n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }]),
  ]);
  res.set('Cache-Control', 'public, max-age=120');
  return ok(res, { items: items.map(postCard), tags: tags.map((t) => ({ tag: t._id, count: t.n })) }, { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
}

export async function getPost(req, res) {
  const post = await BlogPost.findOne({ slug: req.params.slug, published: true }).populate('author', 'name').lean();
  if (!post) throw AppError.notFound('We couldn’t find that story. It may have been moved.');
  // Two more to read next: same tag first, then the latest.
  const more = await BlogPost.find({ published: true, _id: { $ne: post._id }, ...(post.tags?.length ? { tags: { $in: post.tags } } : {}) })
    .sort({ publishedAt: -1 })
    .limit(2)
    .lean();
  if (more.length < 2) {
    more.push(...(await BlogPost.find({ published: true, _id: { $nin: [post._id, ...more.map((m) => m._id)] } }).sort({ publishedAt: -1 }).limit(2 - more.length).lean()));
  }
  res.set('Cache-Control', 'public, max-age=120');
  return ok(res, { ...postCard(post), body: post.body, updatedAt: post.updatedAt, more: more.map(postCard) });
}

/* ── Contact ── */

export async function contact(req, res) {
  const { website, ...body } = req.body;
  // The hidden field is filled in: a bot. Answer as if it worked and keep nothing.
  if (website) return created(res, { received: true });

  const msg = await ContactMessage.create({ ...body, user: req.user?._id, ip: req.ip });
  const [business, hours] = await Promise.all([readSetting('business'), readSetting('hours')]);
  const topic = CONTACT_TOPIC_LABELS[body.topic] || 'Something else';
  try {
    await Promise.all([
      sendEmail(business.email, 'contactReceived', { ...body, topic, url: `${env.CLIENT_URL}/admin/content?tab=messages&message=${msg._id}` }),
      sendEmail(body.email, 'contactThanks', {
        name: body.name,
        topic,
        message: body.message,
        hours: hoursSentence(hours),
        whatsappUrl: business.whatsapp ? `https://wa.me/${business.whatsapp}` : null,
      }),
    ]);
  } catch (err) {
    logger.error({ err }, 'Contact emails failed'); // the message is saved either way
  }
  return created(res, { received: true, id: String(msg._id) });
}
