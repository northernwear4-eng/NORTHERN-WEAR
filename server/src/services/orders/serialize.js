/** What customers and staff see of an order. Internal notes never leave the admin view. */
import { ORDER_STATUS_LABELS } from '@northwear/shared/constants';
import { isTailored } from '@northwear/shared/pricing';
import env from '../../config/env.js';
import { storage } from '../storage/index.js';
import { scopedToken, verifyScopedToken } from '../../utils/crypto.js';

const HOUR = 3600;
export const orderStreamToken = (id) => scopedToken(env.FILE_SIGNING_SECRET, `order:${id}`, 6 * HOUR);
export const verifyOrderStreamToken = (id, token) => verifyScopedToken(env.FILE_SIGNING_SECRET, `order:${id}`, token);

const staffCard = (s) =>
  s && typeof s === 'object' && s.title ? { id: String(s._id), name: s.user?.name || 'North Wear tailor', title: s.title, photoUrl: s.photoUrl || null } : null;

const appointmentCard = (a) =>
  a && typeof a === 'object' && a.start
    ? { id: String(a._id), type: a.type, start: a.start, end: a.end, status: a.status, location: a.location, address: a.address }
    : null;

const isProduct = (i) => i.kind === 'product';
/** Workshop lines that still need measurements (garments and sewn cloth; plain Market goods never do). */
const needsMeasurements = (items = []) => items.some((i) => isTailored(i) && !i.measurementsSnapshot);
/** Lines in the customer's own fabric that haven't reached the workshop yet. */
const needsFabric = (items = []) => items.some((i) => i.ownFabric && !i.ownFabric.receivedAt);
const ownFabricView = (f) =>
  f ? { description: f.description, yards: f.yards || null, handover: f.handover || 'dropoff', receivedAt: f.receivedAt || null, receivedBy: f.receivedBy?.name || null } : null;
/**
 * 'market' (only ready-made goods, the short packed-and-sent journey), 'tailored' (all workshop work,
 * sewn cloth included), or 'mixed': lets the pages show the right journey.
 */
export const orderKind = (items = []) => {
  const workshop = items.filter(isTailored).length;
  return workshop === items.length ? 'tailored' : workshop === 0 ? 'market' : 'mixed';
};
/** A line's display name and picture, whichever kind it is. */
export const lineName = (i) =>
  isProduct(i) ? `${i.sewing ? `${i.sewing.styleName} in ` : ''}${i.productName}${i.variantLabel ? ` (${i.variantLabel})` : ''}` : i.styleName;
const lineImage = (i) => (isProduct(i) ? i.productImage : i.styleImage);

function itemView(i) {
  const job = i.tryOnJob && typeof i.tryOnJob === 'object' ? i.tryOnJob : null;
  if (isProduct(i)) {
    return {
      id: String(i._id),
      kind: 'product',
      name: i.productName,
      image: i.productImage || null,
      product: i.product ? String(i.product._id || i.product) : null,
      productSlug: i.product?.slug || null,
      variantLabel: i.variantLabel || null,
      unit: i.unit || 'piece',
      // Kept so older screens that only know garments still show a name and picture.
      styleName: lineName(i),
      styleImage: i.productImage || null,
      selectionLabels: [],
      qty: i.qty,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      // "Sew it for me": the style it's made into, and the measurements like any garment.
      sewing: i.sewing ? { style: i.sewing.style ? String(i.sewing.style._id || i.sewing.style) : null, styleName: i.sewing.styleName, styleImage: i.sewing.styleImage || null, price: i.sewing.price, notes: i.sewing.notes || null } : null,
      measurementMode: i.sewing ? i.measurementMode : undefined,
      measurements: i.sewing ? i.measurementsSnapshot || null : null,
    };
  }
  return {
    id: String(i._id),
    kind: 'tailored',
    name: i.styleName,
    image: i.styleImage || null,
    style: i.style ? String(i.style._id || i.style) : null,
    // A customer's own design has no public page to link to.
    styleSlug: (!i.style?.customFor && i.style?.slug) || null,
    styleName: i.styleName,
    styleImage: i.styleImage,
    fabric: i.fabric ? String(i.fabric._id || i.fabric) : null,
    fabricName: i.fabricName,
    ownFabric: ownFabricView(i.ownFabric),
    selections: i.selections || {},
    selectionLabels: i.selectionLabels || [],
    monogram: i.monogram || null,
    qty: i.qty,
    unitPrice: i.unitPrice,
    lineTotal: i.lineTotal,
    measurementMode: i.measurementMode,
    measurements: i.measurementsSnapshot || null,
    tryOnImageUrl: job?.resultImage?.publicId && !job.purgedAt ? storage.signedUrl(job.resultImage.publicId, { expiresIn: 6 * HOUR }) : null,
  };
}

export function serializeOrder(o, { admin = false } = {}) {
  const base = {
    id: String(o._id),
    orderNo: o.orderNo,
    status: o.status,
    statusLabel: ORDER_STATUS_LABELS[o.status],
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    dueDate: o.dueDate,
    items: (o.items || []).map(itemView),
    subtotal: o.subtotal,
    deliveryFee: o.deliveryFee,
    discount: o.discount,
    total: o.total,
    paymentPlan: o.paymentPlan,
    amountPaid: o.amountPaid,
    balanceDue: o.balanceDue,
    timeline: (o.timeline || []).map((t) => ({
      status: t.status,
      at: t.at,
      note: t.note || null,
      photos: t.photos || [],
      ...(admin ? { by: t.by?.name || null } : {}),
    })),
    contact: o.contact,
    delivery: o.delivery,
    customerNotes: o.customerNotes || null,
    appointment: appointmentCard(o.appointment),
    tailors: (o.assignedStaff || []).map(staffCard).filter(Boolean),
    canPayBalance: o.balanceDue > 0 && o.status !== 'cancelled',
    awaitingMeasurements: needsMeasurements(o.items),
    awaitingFabric: needsFabric(o.items),
    kind: orderKind(o.items),
    reviewRequestedAt: o.reviewRequestedAt || null,
  };
  if (!admin) return { ...base, streamToken: orderStreamToken(o._id) };
  return {
    ...base,
    streamToken: orderStreamToken(o._id),
    customer: o.user && typeof o.user === 'object' ? { id: String(o.user._id), name: o.user.name, email: o.user.email, phone: o.user.phone || null } : { id: String(o.user) },
    assignedStaff: (o.assignedStaff || []).map((s) => String(s._id || s)),
    internalNotes: (o.internalNotes || []).map((n) => ({ id: String(n._id), text: n.text, at: n.at, by: n.by?.name || null })),
    paymentRefs: o.paymentRefs || [],
    holders: holdersOf(o),
    activity: activityOf(o),
  };
}

const idOf = (v) => (v ? String(v._id || v) : null);
const staffName = (s) => (s && typeof s === 'object' ? s.user?.name || 'A tailor' : 'A tailor');

/**
 * Who has the work right now: each assigned tailor with the moment they were
 * last put on it and who did it. Work assigned before the log existed has no
 * moment to show, so `since` is null.
 */
function holdersOf(o) {
  return (o.assignedStaff || []).map((s) => {
    const entry = (o.activity || []).findLast((a) => a.type === 'assigned' && idOf(a.staff) === idOf(s));
    return { staffId: idOf(s), name: staffName(s), title: s?.title || null, since: entry?.at || null, assignedBy: entry?.by?.name || null };
  });
}

/**
 * One time-stamped list of everything that happened to the order, newest
 * first: stage moves, payments, measurements, bookings (from the customer
 * timeline), assignments and date changes (from the workshop log) and notes.
 * `actor` is 'customer' for things the customer did online, 'team' otherwise.
 */
function activityOf(o) {
  const customerId = idOf(o.user);
  const customerName = o.contact?.name || o.user?.name || 'The customer';
  const who = (by) => (!by || idOf(by) === customerId ? { by: customerName, actor: 'customer' } : { by: by.name || 'A team member', actor: 'team' });
  const out = [];

  let last = null;
  (o.timeline || []).forEach((t, i) => {
    const moved = t.status !== last;
    last = t.status;
    const label = ORDER_STATUS_LABELS[t.status] || t.status;
    const text = i === 0 ? 'Placed the order' : moved ? `Moved it to ${label}` : 'Updated the order';
    out.push({ at: t.at, type: i === 0 ? 'placed' : moved ? 'status' : 'update', text, detail: t.note || null, ...who(t.by) });
  });

  for (const a of o.activity || []) {
    const name = staffName(a.staff);
    const text =
      a.type === 'assigned'
        ? `Assigned ${name}`
        : a.type === 'unassigned'
          ? `Took ${name} off the work`
          : a.dueDate
            ? `Set the promised date to ${new Date(a.dueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' })}`
            : 'Cleared the promised date';
    out.push({ at: a.at, type: a.type, text, detail: null, by: a.by?.name || 'A team member', actor: 'team' });
  }

  for (const n of o.internalNotes || []) out.push({ at: n.at, type: 'note', text: 'Added an internal note', detail: n.text, by: n.by?.name || 'A team member', actor: 'team' });

  return out.sort((a, b) => new Date(b.at) - new Date(a.at));
}

/** Compact row for lists, the Kanban and CSV. */
export function orderRow(o) {
  return {
    id: String(o._id),
    orderNo: o.orderNo,
    status: o.status,
    customer: o.contact?.name || o.user?.name,
    phone: o.contact?.phone,
    email: o.contact?.email,
    items: (o.items || []).map(lineName),
    image: lineImage(o.items?.[0] || {}) || null,
    itemCount: (o.items || []).reduce((n, i) => n + (i.qty || 1), 0),
    total: o.total,
    amountPaid: o.amountPaid,
    balanceDue: o.balanceDue,
    paymentPlan: o.paymentPlan,
    deliveryMethod: o.delivery?.method,
    dueDate: o.dueDate,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    awaitingMeasurements: needsMeasurements(o.items),
    awaitingFabric: needsFabric(o.items),
    kind: orderKind(o.items),
    assignedStaff: (o.assignedStaff || []).map((s) => (s && typeof s === 'object' && s.title ? { id: String(s._id), name: s.user?.name, title: s.title } : { id: String(s) })),
  };
}

export const ORDER_POPULATE = [
  { path: 'assignedStaff', select: 'title photoUrl user', populate: { path: 'user', select: 'name' } },
  { path: 'appointment', select: 'type start end status location address' },
  { path: 'items.tryOnJob', select: 'resultImage purgedAt' },
  { path: 'items.style', select: 'slug customFor' },
  { path: 'items.product', select: 'slug', options: { withDeleted: true } },
];
export const ADMIN_ORDER_POPULATE = [
  ...ORDER_POPULATE,
  { path: 'user', select: 'name email phone' },
  { path: 'timeline.by', select: 'name' },
  { path: 'internalNotes.by', select: 'name' },
  { path: 'activity.by', select: 'name' },
  { path: 'items.ownFabric.receivedBy', select: 'name' },
  { path: 'activity.staff', select: 'title user', populate: { path: 'user', select: 'name' } },
];
