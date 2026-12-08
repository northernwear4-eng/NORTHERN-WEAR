import { isTailored } from '@northwear/shared/pricing';
import logger from '../config/logger.js';
import { Order, MeasurementProfile, Review } from '../models/index.js';
import { ok } from '../utils/respond.js';
import { paginate } from '../utils/paginate.js';
import { AppError } from '../utils/AppError.js';
import { onOrderUpdate } from '../services/events.js';
import { serializeOrder, orderRow, ORDER_POPULATE, verifyOrderStreamToken } from '../services/orders/serialize.js';
import { snapshotProfile } from '../services/orders/checkout.js';
import { changeStatus } from '../services/orders/status.js';
import { renderInvoice } from '../services/orders/invoice.js';

/** Reviews belong to made-to-measure styles, so only orders with one can be reviewed. */
const hasTailored = (order) => order.items.some((i) => i.kind !== 'product');

export async function listOrders(req, res) {
  const filter = { user: req.user._id };
  if (req.query.status === 'active') filter.status = { $nin: ['delivered', 'cancelled'] };
  else if (req.query.status === 'past') filter.status = { $in: ['delivered', 'cancelled'] };
  const { items, meta } = await paginate(Order, { filter, page: req.query.page, limit: req.query.limit, defaultSort: '-createdAt' });
  const reviewed = new Set((await Review.find({ user: req.user._id, order: { $in: items.map((o) => o._id) } }, 'order').lean()).map((r) => String(r.order)));
  return ok(
    res,
    items.map((o) => ({ ...orderRow(o), reviewed: reviewed.has(String(o._id)), canReview: o.status === 'delivered' && hasTailored(o) && !reviewed.has(String(o._id)) })),
    meta
  );
}

async function loadOwn(req, { lean = true } = {}) {
  const q = Order.findOne({ _id: req.params.id, user: req.user._id }).populate(ORDER_POPULATE);
  const order = lean ? await q.lean() : await q;
  if (!order) throw AppError.notFound('We couldn’t find that order.');
  return order;
}

async function fullView(order, userId) {
  const review = await Review.findOne({ user: userId, order: order._id }).lean();
  return {
    ...serializeOrder(order),
    review: review ? { id: String(review._id), rating: review.rating, text: review.text, approved: review.approved, createdAt: review.createdAt } : null,
    canReview: order.status === 'delivered' && hasTailored(order) && !review,
  };
}

export async function getOrder(req, res) {
  const order = await loadOwn(req);
  return ok(res, await fullView(order, req.user._id));
}

/** The customer adds measurements to an order that was paid with "I'll provide later". */
export async function attachMeasurements(req, res) {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
  if (!order) throw AppError.notFound('We couldn’t find that order.');
  if (!['awaiting_measurements', 'received', 'confirmed'].includes(order.status))
    throw AppError.conflict('Your garment is already being cut. Message us if something needs to change.');
  const profile = await MeasurementProfile.findOne({ _id: req.body.profile, user: req.user._id }).lean();
  if (!profile) throw AppError.badRequest('Choose one of your measurement profiles.', { profile: 'Not found' });

  const ids = new Set(req.body.items);
  let changed = 0;
  for (const item of order.items) {
    if (!ids.has(String(item._id)) || !isTailored(item)) continue;
    item.measurementProfile = profile._id;
    item.measurementsSnapshot = snapshotProfile(profile);
    item.measurementMode = 'profile';
    changed += 1;
  }
  if (!changed) throw AppError.badRequest('Those items aren’t on this order.');
  order.markModified('items');
  if (order.status === 'awaiting_measurements' && order.items.every((i) => !isTailored(i) || i.measurementsSnapshot)) {
    await changeStatus(order, 'received', { note: `Measurements received (${profile.label}). Your tailor takes it from here.`, notify: false, by: req.user._id });
  } else {
    order.timeline.push({ status: order.status, note: `Measurements updated (${profile.label}).`, by: req.user._id });
    await order.save();
  }
  return ok(res, await fullView(await loadOwn(req), req.user._id));
}

/** Live tracking. Auth by bearer token or the order-scoped stream token. */
export async function streamOrder(req, res) {
  const id = req.params.id;
  const viaToken = verifyOrderStreamToken(id, req.query.token);
  const filter = viaToken ? { _id: id } : req.user ? { _id: id, user: req.user._id } : null;
  if (!filter) throw AppError.unauthenticated();
  if (!(await Order.exists(filter))) throw AppError.notFound('We couldn’t find that order.');

  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 4000\n\n');

  let closed = false;
  let last = '';
  const reload = async () => {
    if (closed) return;
    try {
      const o = await Order.findOne(filter).populate(ORDER_POPULATE).lean();
      if (!o || closed) return;
      const fp = `${o.status}:${new Date(o.updatedAt).getTime()}`;
      if (fp === last) return;
      const first = !last;
      last = fp;
      if (!first) res.write(`event: order\ndata: ${JSON.stringify(serializeOrder(o))}\n\n`);
    } catch (err) {
      logger.warn({ err: err.message }, 'Order SSE reload failed');
    }
  };
  await reload(); // fingerprint only: the page already has the order
  const unsubscribe = onOrderUpdate(id, reload);
  const poll = setInterval(reload, 5000); // other processes (workers) still reach the page
  const heartbeat = setInterval(() => !closed && res.write(': ping\n\n'), 15_000);
  const maxLife = setTimeout(finish, 10 * 60 * 1000);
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
}

export async function invoice(req, res) {
  const order = await Order.findOne({ _id: req.params.id, user: req.user._id }).lean();
  if (!order) throw AppError.notFound('We couldn’t find that order.');
  return renderInvoice(order, res);
}
