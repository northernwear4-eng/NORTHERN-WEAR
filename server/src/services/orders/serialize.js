/** What customers and staff see of an order. Internal notes never leave the admin view. */
import { ORDER_STATUS_LABELS } from '@northwear/shared/constants';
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

function itemView(i) {
  const job = i.tryOnJob && typeof i.tryOnJob === 'object' ? i.tryOnJob : null;
  return {
    id: String(i._id),
    style: i.style ? String(i.style._id || i.style) : null,
    styleSlug: i.style?.slug || null,
    styleName: i.styleName,
    styleImage: i.styleImage,
    fabric: i.fabric ? String(i.fabric._id || i.fabric) : null,
    fabricName: i.fabricName,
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
    awaitingMeasurements: (o.items || []).some((i) => !i.measurementsSnapshot),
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
  };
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
    items: (o.items || []).map((i) => i.styleName),
    image: o.items?.[0]?.styleImage || null,
    itemCount: (o.items || []).reduce((n, i) => n + (i.qty || 1), 0),
    total: o.total,
    amountPaid: o.amountPaid,
    balanceDue: o.balanceDue,
    paymentPlan: o.paymentPlan,
    deliveryMethod: o.delivery?.method,
    dueDate: o.dueDate,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    awaitingMeasurements: (o.items || []).some((i) => !i.measurementsSnapshot),
    assignedStaff: (o.assignedStaff || []).map((s) => (s && typeof s === 'object' && s.title ? { id: String(s._id), name: s.user?.name, title: s.title } : { id: String(s) })),
  };
}

export const ORDER_POPULATE = [
  { path: 'assignedStaff', select: 'title photoUrl user', populate: { path: 'user', select: 'name' } },
  { path: 'appointment', select: 'type start end status location address' },
  { path: 'items.tryOnJob', select: 'resultImage purgedAt' },
  { path: 'items.style', select: 'slug' },
];
export const ADMIN_ORDER_POPULATE = [
  ...ORDER_POPULATE,
  { path: 'user', select: 'name email phone' },
  { path: 'timeline.by', select: 'name' },
  { path: 'internalNotes.by', select: 'name' },
];
