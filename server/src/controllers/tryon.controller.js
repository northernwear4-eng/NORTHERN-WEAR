import crypto from 'node:crypto';
import { ERROR_CODES } from '@northwear/shared/constants';
import { computeStylePrice, sanitizeSelections, defaultSelections } from '@northwear/shared/pricing';
import logger from '../config/logger.js';
import { TryOnJob, User, Cart, Style } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok, created } from '../utils/respond.js';
import { sha256 } from '../utils/crypto.js';
import { ownerOf } from '../middleware/guest.js';
import { storage } from '../services/storage/index.js';
import { onJobUpdate } from '../services/events.js';
import { enqueue } from '../services/jobs/agenda.js';
import { getQuota } from '../services/tryon/quota.js';
import { resolveGarment } from '../services/tryon/garment.js';
import { serializeJob, streamToken, verifyStreamToken, JOB_POPULATE } from '../services/tryon/serialize.js';
import { purgeJob, purgeOwner, retentionDays } from '../services/tryon/cleanup.js';
import { activeProvider, providerByName } from '../services/tryon/providers/index.js';
import { nudge } from '../services/tryon/worker.js';
import { readSetting } from '../services/siteSettings.js';
import { createPayment } from '../services/orders/checkout.js';

const DAY = 24 * 60 * 60 * 1000;
const TERMINAL = new Set(['succeeded', 'failed', 'expired']);

const quotaArgs = (req) => ({ user: req.user, guestId: req.guestId, ip: req.ip });
const withToken = (job) => ({ ...serializeJob(job), streamToken: streamToken(job._id) });

/** Jobs the requester can see: their account's, plus this browser's guest jobs. */
function ownerFilter(req) {
  if (req.user) return req.guestId ? { $or: [{ user: req.user._id }, { user: null, guestId: req.guestId }] } : { user: req.user._id };
  if (req.guestId) return { user: null, guestId: req.guestId };
  return null;
}

async function findOwnJob(req, id, { populate = true } = {}) {
  const filter = ownerFilter(req);
  if (!filter) throw AppError.notFound("We couldn't find that try-on.");
  const q = TryOnJob.findOne({ _id: id, ...filter });
  if (populate) q.populate(JOB_POPULATE);
  const job = await q.lean();
  if (!job) throw AppError.notFound("We couldn't find that try-on.");
  return job;
}

/** May this requester use this uploaded photo? */
async function ownsPhoto(req, publicId) {
  const prefixes = [req.user && `tryon/u_${req.user._id}/`, req.guestId && `tryon/g_${req.guestId}/`].filter(Boolean);
  if (prefixes.some((p) => publicId.startsWith(p)) && !publicId.includes('/results/')) return true;
  if (req.user && String(req.user.tryOnPhoto?.publicId) === publicId) return true;
  const filter = ownerFilter(req);
  return !!(filter && (await TryOnJob.exists({ ...filter, 'personImage.publicId': publicId, purgedAt: null })));
}

/* ───────────────────────── Quota & upload ───────────────────────── */

export async function quota(req, res) {
  // `mode` lets the studio say up front whether results are AI-fitted or a preview board.
  return ok(res, { ...(await getQuota(quotaArgs(req))), mode: activeProvider().name === 'mock' ? 'preview' : 'ai' });
}

/* ── Credit packs: extra try-ons once the daily allowance is used ── */

const packView = (p) => ({ id: p.id, credits: p.credits, price: p.price, each: Math.round(p.price / p.credits) });

export async function creditPacks(req, res) {
  const cfg = await readSetting('tryon.credits');
  res.set('Cache-Control', 'private, max-age=60');
  return ok(res, { enabled: !!cfg.enabled, packs: cfg.enabled ? cfg.packs.map(packView) : [], balance: req.user?.tryOnCredits ?? null });
}

/** Starts a Paystack payment for a pack. Credits are only added by the verified webhook. */
export async function buyCredits(req, res) {
  const cfg = await readSetting('tryon.credits');
  if (!cfg.enabled) throw AppError.badRequest('Try-on packs aren’t on sale right now.');
  const pack = cfg.packs.find((p) => p.id === req.body.pack);
  if (!pack) throw AppError.badRequest('That pack is no longer available. Pick another.', { pack: 'Not available' });
  const init = await createPayment({
    user: req.user,
    amount: pack.price,
    email: req.user.email,
    purpose: 'tryon_credits',
    returnPath: '/account/try-ons',
    metadata: { kind: 'credits', email: req.user.email, pack: pack.id, credits: pack.credits },
  });
  return created(res, init);
}

export async function uploadSignature(req, res) {
  const owner = ownerOf(req);
  const params = storage.uploadParams({ folder: `tryon/${owner.key}`, publicId: crypto.randomUUID(), private: true });
  return ok(res, params);
}

/** The signed-in customer's saved photo, for one-tap reuse. */
export async function savedPhoto(req, res) {
  const photo = req.user?.tryOnPhoto;
  if (!photo?.publicId) return ok(res, null);
  return ok(res, { publicId: photo.publicId, url: storage.signedUrl(photo.publicId, { expiresIn: 6 * 3600 }), uploadedAt: photo.uploadedAt });
}

export async function deleteSavedPhoto(req, res) {
  const key = req.user.tryOnPhoto?.publicId;
  await User.updateOne({ _id: req.user._id }, { $unset: { tryOnPhoto: 1 } });
  if (key && !(await TryOnJob.exists({ 'personImage.publicId': key, purgedAt: null }))) await storage.remove(key, { private: true }).catch(() => {});
  return ok(res, { deleted: true });
}

/* ───────────────────────────── Jobs ───────────────────────────── */

export async function createJob(req, res) {
  const { personImage, styleId, fabricId, selections, consent, savePhoto } = req.body;
  const owner = ownerOf(req);

  // Consent: required once per account; guests confirm with each job (the client remembers it).
  const hasConsent = req.user?.consent?.tryOnPhotos;
  if (!hasConsent && !consent) {
    throw new AppError(400, ERROR_CODES.CONSENT_REQUIRED, 'Please agree to how we use your photo before trying on.', {
      consent: 'Please tick this box to continue.',
    });
  }

  if (!(await ownsPhoto(req, personImage.publicId))) throw AppError.forbidden("That photo isn't yours to use.");
  if (!(await storage.exists(personImage.publicId, { private: true }))) {
    throw AppError.badRequest('Your photo has expired or was deleted. Please upload it again.', { personImage: 'Please upload your photo again.' });
  }

  const { style, garment } = await resolveGarment(styleId, fabricId);
  const personImageHash = personImage.hash || sha256(personImage.publicId);

  // Idempotency: the same photo + garment within 24 hours returns the earlier result.
  const existing = await TryOnJob.findOne({
    ...ownerFilter(req),
    personImageHash,
    'garment.style': garment.style,
    'garment.fabric': garment.fabric || null,
    status: { $in: ['queued', 'processing', 'succeeded'] },
    purgedAt: null,
    createdAt: { $gte: new Date(Date.now() - DAY) },
  })
    .populate(JOB_POPULATE)
    .lean();
  if (existing) return ok(res, { job: withToken(existing), cached: true });

  // Quota: daily allowance first, then purchased credits.
  const q = await getQuota(quotaArgs(req));
  const overDaily = q.used >= q.limit;
  if (q.remaining <= 0) {
    const resets = q.resetsAt.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Lagos' });
    throw new AppError(
      429,
      ERROR_CODES.QUOTA_EXCEEDED,
      q.isGuest
        ? `You've used today's ${q.limit} free try-ons. Create a free account for ${q.accountLimit} a day, or come back after ${resets}.`
        : `You've used today's ${q.limit} try-ons. They reset at ${resets}.`
    );
  }
  if (req.user && overDaily) {
    const paid = await User.updateOne({ _id: req.user._id, tryOnCredits: { $gt: 0 } }, { $inc: { tryOnCredits: -1 } });
    if (!paid.modifiedCount) throw new AppError(429, ERROR_CODES.QUOTA_EXCEEDED, "You've used today's try-ons.");
  }

  if (req.user) {
    const set = {};
    if (!hasConsent) set['consent.tryOnPhotos'] = true;
    if (savePhoto) set.tryOnPhoto = { publicId: personImage.publicId, uploadedAt: new Date() };
    if (Object.keys(set).length) await User.updateOne({ _id: req.user._id }, { $set: set });
  }

  const days = await retentionDays();
  const job = await TryOnJob.create({
    user: req.user?._id,
    guestId: owner.type === 'guest' ? owner.id : req.guestId,
    ip: req.ip,
    personImage: { publicId: personImage.publicId },
    personImageHash,
    garment,
    selections: { ...defaultSelections(style), ...sanitizeSelections(style, selections) },
    provider: activeProvider().name,
    expiresAt: new Date(Date.now() + days * DAY),
  });
  await enqueue('tryon:run', { jobId: String(job._id) });

  const fresh = await TryOnJob.findById(job._id).populate(JOB_POPULATE).lean();
  return res.status(202).json({ success: true, data: { job: withToken(fresh), cached: false } });
}

export async function getJob(req, res) {
  return ok(res, withToken(await findOwnJob(req, req.params.id)));
}

export async function listJobs(req, res) {
  const filter = ownerFilter(req);
  if (!filter) return ok(res, [], { total: 0 });
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 24));
  const q = { ...filter, purgedAt: null, status: { $ne: 'failed' }, ...(req.query.saved === 'true' ? { savedToGallery: true } : {}) };
  const [items, total] = await Promise.all([
    TryOnJob.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate(JOB_POPULATE).lean(),
    TryOnJob.countDocuments(q),
  ]);
  return ok(res, items.map(serializeJob), { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
}

/**
 * Server-Sent Events: pushes the job whenever it changes, until it finishes.
 * Also re-reads the database every few seconds, so updates arrive even if the
 * worker runs in another process.
 */
export async function streamJob(req, res) {
  const id = req.params.id;
  let job;
  if (verifyStreamToken(id, req.query.token)) job = await TryOnJob.findById(id).populate(JOB_POPULATE).lean();
  else job = await TryOnJob.findOne({ _id: id, ...(ownerFilter(req) || { _id: null }) }).populate(JOB_POPULATE).lean();
  if (!job) throw AppError.notFound("We couldn't find that try-on.");

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');

  let closed = false;
  let lastSent = '';
  const send = (doc) => {
    if (closed || !doc) return;
    const data = serializeJob(doc);
    const fingerprint = `${data.status}:${String(doc.updatedAt)}`;
    if (fingerprint === lastSent) return;
    lastSent = fingerprint;
    res.write(`event: job\ndata: ${JSON.stringify(data)}\n\n`);
    if (TERMINAL.has(data.status)) finish();
  };
  const reload = async () => {
    try {
      send(await TryOnJob.findById(id).populate(JOB_POPULATE).lean());
    } catch (err) {
      logger.warn({ err: err.message }, 'SSE reload failed');
    }
  };

  const unsubscribe = onJobUpdate(id, reload);
  const poll = setInterval(reload, 3000);
  const heartbeat = setInterval(() => !closed && res.write(': ping\n\n'), 15_000);
  const maxLife = setTimeout(finish, 5 * 60 * 1000); // clients reconnect if it's still running

  function finish() {
    if (closed) return;
    closed = true;
    unsubscribe();
    clearInterval(poll);
    clearInterval(heartbeat);
    clearTimeout(maxLife);
    res.end();
  }
  req.on('close', finish);
  send(job);
}

export async function feedback(req, res) {
  const job = await findOwnJob(req, req.params.id, { populate: false });
  if (job.status !== 'succeeded') throw AppError.badRequest('You can rate a try-on once it is ready.');
  await TryOnJob.updateOne({ _id: job._id }, { rating: req.body.rating });
  return ok(res, { rating: req.body.rating });
}

export async function updateJob(req, res) {
  const job = await findOwnJob(req, req.params.id, { populate: false });
  await TryOnJob.updateOne({ _id: job._id }, { savedToGallery: req.body.savedToGallery });
  return ok(res, serializeJob(await TryOnJob.findById(job._id).populate(JOB_POPULATE).lean()));
}

export async function deleteJob(req, res) {
  const job = await findOwnJob(req, req.params.id, { populate: false });
  await purgeJob(job);
  return ok(res, { deleted: true });
}

export async function deleteAllPhotos(req, res) {
  if (!req.user && !req.guestId) return ok(res, { deletedJobs: 0 });
  return ok(res, await purgeOwner({ user: req.user, guestId: req.guestId }));
}

/** "Order this look": puts the exact style, fabric and options into the cart. */
export async function addToCart(req, res) {
  const job = await findOwnJob(req, req.params.id, { populate: false });
  if (job.status !== 'succeeded') throw AppError.badRequest('This try-on is not ready yet.');
  const style = await Style.findOne({ _id: job.garment.style, published: true }).lean();
  if (!style) throw AppError.badRequest('This style is no longer available.');

  const selections = { ...defaultSelections(style), ...sanitizeSelections(style, job.selections) };
  const item = {
    style: style._id,
    fabric: job.garment.fabric || style.defaultFabric,
    selections,
    qty: 1,
    unitPrice: computeStylePrice(style, selections),
    tryOnJob: job._id,
  };

  const filter = req.user ? { user: req.user._id } : { guestId: req.guestId };
  if (!req.user && !req.guestId) throw AppError.badRequest('Please enable cookies to use the cart.');
  let cart = await Cart.findOne(filter);
  if (!cart) cart = new Cart({ ...filter, items: [] });
  let line = cart.items.find((i) => String(i.tryOnJob) === String(job._id));
  if (!line) {
    cart.items.push(item);
    line = cart.items[cart.items.length - 1];
  }
  await cart.save();
  await TryOnJob.updateOne({ _id: job._id }, { convertedToCart: true });
  return created(res, { cartItemId: String(line._id), itemCount: cart.items.reduce((n, i) => n + i.qty, 0) });
}

/** Provider webhook. Bodies are untrusted: we only use the id, then ask the provider directly. */
export async function webhook(req, res) {
  const provider = providerByName(req.params.provider);
  if (!provider?.parseWebhook) throw AppError.notFound();
  const parsed = provider.parseWebhook(req);
  if (parsed) {
    const job = await TryOnJob.findOne({ providerJobId: parsed.providerJobId, provider: provider.name }, '_id status').lean();
    if (job && job.status === 'processing') nudge(parsed.providerJobId);
  }
  return ok(res, { received: true });
}

