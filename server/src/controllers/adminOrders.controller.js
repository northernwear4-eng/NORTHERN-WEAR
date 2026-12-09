import { isTailored } from '@northwear/shared/pricing';
import crypto from 'node:crypto';
import { ORDER_ACTIVE_STATUSES, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, MANUAL_PAYMENT_METHODS } from '@northwear/shared/constants';
import { Order, Payment, User, Staff, MeasurementProfile, Appointment, TryOnJob, Review, SavedDesign } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { paginate, escapeRegex } from '../utils/paginate.js';
import { AppError } from '../utils/AppError.js';
import { storage } from '../services/storage/index.js';
import { emitOrderUpdate } from '../services/events.js';
import { changeStatus } from '../services/orders/status.js';
import { setAssignedStaff, setDueDate, notifyAssigned } from '../services/orders/assign.js';
import { snapshotProfile, newRef } from '../services/orders/checkout.js';
import { serializeOrder, orderRow, ADMIN_ORDER_POPULATE } from '../services/orders/serialize.js';
import { renderInvoice } from '../services/orders/invoice.js';
import { profileView } from './account.controller.js';
import { appointmentView } from './appointments.controller.js';
import { localDay } from '../services/appointments.js';

const DAY = 86_400_000;
const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const kanoDay = (d) => new Date(`${d}T00:00:00+01:00`);

/* ─────────────────────────── CSV ──────────────────────────── */
const csvCell = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function sendCsv(res, filename, header, rows) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`\uFEFF${[header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')}`);
}

/* ────────────────────────── Orders ────────────────────────── */
function orderFilter(q) {
  const f = {};
  if (q.status === 'active') f.status = { $in: ORDER_ACTIVE_STATUSES };
  else if (q.status) f.status = q.status;
  if (q.plan) f.paymentPlan = q.plan;
  if (q.staff) f.assignedStaff = q.staff;
  if (q.balance === 'due') f.balanceDue = { $gt: 0 };
  if (q.balance === 'clear') f.balanceDue = { $lte: 0 };
  if (q.from || q.to) {
    f.createdAt = {};
    if (q.from) f.createdAt.$gte = kanoDay(q.from);
    if (q.to) f.createdAt.$lt = new Date(kanoDay(q.to).getTime() + DAY);
  }
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    f.$or = [{ orderNo: rx }, { 'contact.name': rx }, { 'contact.email': rx }, { 'contact.phone': rx }, { 'items.styleName': rx }, { 'items.productName': rx }];
  }
  return f;
}

const ROW_POPULATE = { path: 'assignedStaff', select: 'title user', populate: { path: 'user', select: 'name' } };

export async function listOrders(req, res) {
  const q = req.query;
  const filter = orderFilter(q);
  if (q.format === 'csv') {
    const rows = await Order.find(filter).sort({ createdAt: -1 }).limit(5000).populate(ROW_POPULATE).lean();
    return sendCsv(
      res,
      `north-wear-orders-${localDay(new Date())}.csv`,
      ['Order', 'Placed', 'Customer', 'Phone', 'Email', 'Items', 'Status', 'Plan', 'Total', 'Paid', 'Balance', 'Fulfilment', 'Due', 'Tailors'],
      rows.map((o) => {
        const r = orderRow(o);
        return [r.orderNo, o.createdAt, r.customer, r.phone, r.email, r.items.join('; '), ORDER_STATUS_LABELS[r.status], r.paymentPlan, r.total, r.amountPaid, r.balanceDue, r.deliveryMethod, o.dueDate, r.assignedStaff.map((s) => s.name).join('; ')];
      })
    );
  }
  const { items, meta } = await paginate(Order, {
    filter,
    page: q.page,
    limit: q.limit,
    sort: q.sort,
    sortable: ['createdAt', 'total', 'balanceDue', 'dueDate', 'orderNo', 'status'],
    populate: ROW_POPULATE,
  });
  return ok(res, items.map(orderRow), meta);
}

/** Kanban: everything in production, plus the last fortnight of deliveries. */
export async function board(_req, res) {
  const [active, recent] = await Promise.all([
    Order.find({ status: { $in: ORDER_ACTIVE_STATUSES } }).sort({ dueDate: 1 }).limit(500).populate(ROW_POPULATE).lean(),
    Order.find({ status: 'delivered', updatedAt: { $gte: new Date(Date.now() - 14 * DAY) } }).sort({ updatedAt: -1 }).limit(60).populate(ROW_POPULATE).lean(),
  ]);
  return ok(res, [...active, ...recent].map(orderRow));
}

/**
 * The signed-in team member's own bench: unfinished orders they are on, with
 * when they were put on each one and by whom. Soonest promised date first.
 */
export async function myWork(req, res) {
  const staff = await Staff.findOne({ user: req.user._id }, '_id').lean();
  if (!staff) return ok(res, { staffId: null, items: [] });
  const list = await Order.find({ assignedStaff: staff._id, status: { $in: ORDER_ACTIVE_STATUSES } })
    .limit(100)
    .populate([ROW_POPULATE, { path: 'activity.by', select: 'name' }])
    .lean();
  const time = (d) => (d ? new Date(d).getTime() : Infinity);
  list.sort((a, b) => time(a.dueDate) - time(b.dueDate) || time(a.createdAt) - time(b.createdAt));
  return ok(res, { staffId: String(staff._id), items: list.map((o) => ({ ...orderRow(o), ...heldBy(o, staff._id) })) });
}

/** When this tailor was last put on the order, and by whom (null for work assigned before the log existed). */
function heldBy(order, staffId) {
  const entry = (order.activity || []).findLast((a) => a.type === 'assigned' && String(a.staff?._id || a.staff) === String(staffId));
  return { since: entry?.at || null, assignedBy: entry?.by?.name || null };
}

async function loadOrder(id) {
  const o = await Order.findById(id);
  if (!o) throw AppError.notFound('We couldn’t find that order.');
  return o;
}

async function adminView(id) {
  const o = await Order.findById(id).populate(ADMIN_ORDER_POPULATE).lean();
  if (!o) throw AppError.notFound('We couldn’t find that order.');
  const payments = await Payment.find({ $or: [{ ref: { $in: o.paymentRefs || [] } }, { targetId: o._id }] }).sort({ createdAt: -1 }).lean();
  return {
    ...serializeOrder(o, { admin: true }),
    payments: payments.map(paymentRow),
  };
}

export async function getOrder(req, res) {
  return ok(res, await adminView(req.params.id));
}

const photoUrls = (photos, orderId) => {
  if (photos.some((p) => !p.includes(`orders/${orderId}/`))) throw AppError.badRequest('Please upload the photos again.', { photos: 'Upload again' });
  return photos.map((p) => storage.publicUrl(p));
};

export async function updateStatus(req, res) {
  const order = await loadOrder(req.params.id);
  const { status, note, photos, notify } = req.body;
  await changeStatus(order, status, { note, photos: photoUrls(photos, order._id), notify, by: req.user._id });
  return ok(res, await adminView(order._id));
}

export async function bulkStatus(req, res) {
  const { ids, status, note } = req.body;
  const results = { updated: [], failed: [] };
  for (const id of ids) {
    try {
      const order = await loadOrder(id);
      await changeStatus(order, status, { note, by: req.user._id });
      results.updated.push(id);
    } catch (err) {
      results.failed.push({ id, message: err.message });
    }
  }
  return ok(res, results);
}

export async function updateOrder(req, res) {
  const order = await loadOrder(req.params.id);
  const b = req.body;
  const added = b.assignedStaff ? await setAssignedStaff(order, b.assignedStaff, req.user._id) : [];
  if (b.dueDate !== undefined) setDueDate(order, b.dueDate, req.user._id);
  await order.save();
  emitOrderUpdate(String(order._id));
  await notifyAssigned(order, added, req.user._id);
  return ok(res, await adminView(order._id));
}

export async function addNote(req, res) {
  const order = await loadOrder(req.params.id);
  order.internalNotes.push({ text: req.body.text, by: req.user._id });
  await order.save();
  return created(res, await adminView(order._id));
}

/** Measurements taken in person: saved to the customer's profiles and the order snapshot. */
export async function recordMeasurements(req, res) {
  const order = await loadOrder(req.params.id);
  const { items, ...data } = req.body;
  const profile = await MeasurementProfile.create({ ...data, user: order.user, source: 'in_person', takenBy: req.user._id });
  if (!(await MeasurementProfile.exists({ user: order.user, isDefault: true, _id: { $ne: profile._id } }))) {
    profile.isDefault = true;
    await profile.save();
  }
  const ids = new Set(items);
  for (const item of order.items) {
    if (!ids.has(String(item._id)) || !isTailored(item)) continue;
    item.measurementProfile = profile._id;
    item.measurementsSnapshot = snapshotProfile(profile.toObject());
    item.measurementMode = 'profile';
  }
  order.markModified('items');
  if (order.status === 'awaiting_measurements' && order.items.every((i) => !isTailored(i) || i.measurementsSnapshot)) {
    await changeStatus(order, 'received', { note: 'Measurements taken at the workshop. Your tailor takes it from here.', by: req.user._id });
  } else {
    order.timeline.push({ status: order.status, note: 'Measurements recorded by the workshop.', by: req.user._id });
    await order.save();
    emitOrderUpdate(String(order._id));
  }
  return created(res, await adminView(order._id));
}

/**
 * The customer's own fabric has arrived (or the tick was a mistake). Recorded on the
 * line with who and when; the customer sees a note on their order page.
 */
export async function fabricReceived(req, res) {
  const order = await loadOrder(req.params.id);
  const item = order.items.id(req.params.itemId);
  if (!item?.ownFabric) throw AppError.badRequest('That garment isn’t being made from the customer’s own fabric.');
  const { received } = req.body;
  if (!!item.ownFabric.receivedAt === received) return ok(res, await adminView(order._id));
  item.ownFabric.receivedAt = received ? new Date() : undefined;
  item.ownFabric.receivedBy = received ? req.user._id : undefined;
  order.markModified('items');
  order.timeline.push({
    status: order.status,
    note: received ? `Your fabric for the ${item.styleName} has arrived at the workshop.` : `Fabric for the ${item.styleName} marked as not received yet.`,
    by: req.user._id,
  });
  await order.save();
  emitOrderUpdate(String(order._id));
  return ok(res, await adminView(order._id));
}

/** Cash, transfer or POS taken at the counter. */
export async function recordPayment(req, res) {
  const order = await loadOrder(req.params.id);
  const { amount, method, note } = req.body;
  if (amount > order.balanceDue) throw AppError.badRequest(`The balance is ${naira(order.balanceDue)}.`, { amount: `Up to ${naira(order.balanceDue)}` });
  const ref = newRef('NWM');
  await Payment.create({
    user: order.user,
    ref,
    provider: 'manual',
    purpose: 'order',
    targetId: order._id,
    amount,
    status: 'success',
    paidAt: new Date(),
    metadata: { kind: 'balance', method, note, recordedBy: String(req.user._id), orderId: String(order._id), orderNo: order.orderNo, fulfilledAt: new Date() },
  });
  order.amountPaid += amount;
  order.balanceDue = Math.max(0, order.balanceDue - amount);
  order.paymentRefs.push(ref);
  order.timeline.push({ status: order.status, note: `${naira(amount)} received by ${MANUAL_PAYMENT_METHODS[method].toLowerCase()}.`, by: req.user._id });
  await order.save();
  emitOrderUpdate(String(order._id));
  return created(res, await adminView(order._id));
}

export async function photoSignature(req, res) {
  await loadOrder(req.params.id);
  return ok(res, storage.uploadParams({ folder: `orders/${req.params.id}`, publicId: crypto.randomUUID(), maxBytes: 10 * 1024 * 1024 }));
}

export async function invoice(req, res) {
  const order = await Order.findById(req.params.id).lean();
  if (!order) throw AppError.notFound();
  return renderInvoice(order, res);
}

/* ──────────────────────── Customers ───────────────────────── */
export async function listCustomers(req, res) {
  const q = req.query;
  const filter = { roles: 'customer' };
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const { items, meta } = await paginate(User, { filter, page: q.page, limit: q.limit, sort: q.sort, sortable: ['createdAt', 'name', 'lastLoginAt'], select: 'name email phone createdAt lastLoginAt' });
  const stats = await Order.aggregate([
    { $match: { user: { $in: items.map((u) => u._id) }, status: { $ne: 'cancelled' } } },
    { $group: { _id: '$user', orders: { $sum: 1 }, spent: { $sum: '$amountPaid' }, balance: { $sum: '$balanceDue' }, lastOrderAt: { $max: '$createdAt' } } },
  ]);
  const by = new Map(stats.map((s) => [String(s._id), s]));
  return ok(
    res,
    items.map((u) => {
      const s = by.get(String(u._id)) || {};
      return { id: String(u._id), name: u.name, email: u.email, phone: u.phone || null, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null, orders: s.orders || 0, spent: s.spent || 0, balance: s.balance || 0, lastOrderAt: s.lastOrderAt || null };
    }),
    meta
  );
}

export async function getCustomer(req, res) {
  const u = await User.findById(req.params.id, 'name email phone createdAt lastLoginAt roles wishlist emailVerified').lean();
  if (!u) throw AppError.notFound('We couldn’t find that customer.');
  const [orders, profiles, appointments, tryOns, reviews, designs] = await Promise.all([
    Order.find({ user: u._id }).sort({ createdAt: -1 }).limit(50).populate(ROW_POPULATE).lean(),
    MeasurementProfile.find({ user: u._id }).sort({ isDefault: -1, updatedAt: -1 }).lean(),
    Appointment.find({ user: u._id }).sort({ start: -1 }).limit(20).populate({ path: 'staff', select: 'title user', populate: { path: 'user', select: 'name' } }).lean(),
    TryOnJob.countDocuments({ user: u._id }),
    Review.countDocuments({ user: u._id }),
    SavedDesign.countDocuments({ user: u._id }),
  ]);
  const live = orders.filter((o) => o.status !== 'cancelled');
  return ok(res, {
    id: String(u._id),
    name: u.name,
    email: u.email,
    phone: u.phone || null,
    emailVerified: !!u.emailVerified,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || null,
    totals: { orders: live.length, spent: live.reduce((n, o) => n + o.amountPaid, 0), balance: live.reduce((n, o) => n + o.balanceDue, 0) },
    counts: { tryOns, reviews, designs, wishlist: u.wishlist?.length || 0 },
    orders: orders.map(orderRow),
    profiles: profiles.map(profileView),
    appointments: appointments.map((a) => appointmentView(a)),
  });
}

/* ───────────────────────── Payments ───────────────────────── */
function paymentRow(p) {
  return {
    id: String(p._id),
    ref: p.ref,
    provider: p.provider,
    method: p.provider === 'manual' ? MANUAL_PAYMENT_METHODS[p.metadata?.method] : p.provider === 'mock' ? 'Test' : 'Paystack',
    purpose: p.purpose,
    kind: p.metadata?.kind || null,
    amount: p.amount,
    currency: p.currency,
    status: p.status,
    statusLabel: PAYMENT_STATUS_LABELS[p.status],
    paidAt: p.paidAt || null,
    createdAt: p.createdAt,
    customer: p.user && typeof p.user === 'object' ? { id: String(p.user._id), name: p.user.name, email: p.user.email } : null,
    order: p.targetId && p.metadata?.orderNo ? { id: String(p.targetId), orderNo: p.metadata.orderNo } : null,
    failure: p.metadata?.failure || null,
  };
}

export async function listPayments(req, res) {
  const q = req.query;
  const filter = {};
  if (q.status) filter.status = q.status;
  if (q.purpose) filter.purpose = q.purpose;
  if (q.from || q.to) {
    filter.createdAt = {};
    if (q.from) filter.createdAt.$gte = kanoDay(q.from);
    if (q.to) filter.createdAt.$lt = new Date(kanoDay(q.to).getTime() + DAY);
  }
  if (q.q) filter.$or = [{ ref: new RegExp(escapeRegex(q.q), 'i') }, { 'metadata.orderNo': new RegExp(escapeRegex(q.q), 'i') }];
  const populate = { path: 'user', select: 'name email' };
  if (q.format === 'csv') {
    const rows = (await Payment.find(filter).sort({ createdAt: -1 }).limit(5000).populate(populate).lean()).map(paymentRow);
    return sendCsv(
      res,
      `north-wear-payments-${localDay(new Date())}.csv`,
      ['Reference', 'Created', 'Paid', 'Customer', 'Email', 'Order', 'Amount', 'Status', 'Method', 'Purpose'],
      rows.map((p) => [p.ref, p.createdAt, p.paidAt, p.customer?.name, p.customer?.email, p.order?.orderNo, p.amount, p.statusLabel, p.method, p.kind || p.purpose])
    );
  }
  const [{ items, meta }, totals] = await Promise.all([
    paginate(Payment, { filter, page: q.page, limit: q.limit, sort: q.sort, sortable: ['createdAt', 'amount', 'paidAt'], populate }),
    Payment.aggregate([{ $match: { ...filter, status: 'success' } }, { $group: { _id: null, sum: { $sum: '$amount' }, n: { $sum: 1 } } }]),
  ]);
  return ok(res, items.map(paymentRow), { ...meta, received: totals[0]?.sum || 0, receivedCount: totals[0]?.n || 0 });
}

/* ───────────────────────── Dashboard ──────────────────────── */
export async function commerceStats(_req, res) {
  const today = localDay(new Date());
  const monthStart = kanoDay(`${today.slice(0, 7)}-01`);
  const dayStart = kanoDay(today);
  const [byStatus, revenue, balance, todayAppts, upcoming, pendingReviews, overdue] = await Promise.all([
    Order.aggregate([{ $match: { status: { $in: ORDER_ACTIVE_STATUSES } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Payment.aggregate([{ $match: { status: 'success', paidAt: { $gte: monthStart } } }, { $group: { _id: null, sum: { $sum: '$amount' } } }]),
    Order.aggregate([{ $match: { status: { $in: ORDER_ACTIVE_STATUSES } } }, { $group: { _id: null, sum: { $sum: '$balanceDue' } } }]),
    Appointment.countDocuments({ status: { $in: ['pending', 'confirmed'] }, start: { $gte: dayStart, $lt: new Date(dayStart.getTime() + DAY) } }),
    Appointment.find({ status: { $in: ['pending', 'confirmed'] }, start: { $gte: new Date() } })
      .sort({ start: 1 })
      .limit(5)
      .populate([{ path: 'staff', select: 'title user', populate: { path: 'user', select: 'name' } }, { path: 'user', select: 'name email phone' }])
      .lean(),
    Review.countDocuments({ approved: false }),
    Order.countDocuments({ status: { $in: ORDER_ACTIVE_STATUSES.filter((s) => s !== 'ready') }, dueDate: { $lt: new Date() } }),
  ]);
  const counts = Object.fromEntries(byStatus.map((s) => [s._id, s.n]));
  return ok(res, {
    orders: { active: byStatus.reduce((n, s) => n + s.n, 0), byStatus: counts, awaitingMeasurements: counts.awaiting_measurements || 0, ready: counts.ready || 0, overdue },
    revenueThisMonth: revenue[0]?.sum || 0,
    outstanding: balance[0]?.sum || 0,
    appointments: { today: todayAppts, upcoming: upcoming.map((a) => appointmentView(a, { admin: true })) },
    pendingReviews,
  });
}
