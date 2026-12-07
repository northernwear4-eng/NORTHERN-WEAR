import { APPOINTMENT_TYPE_LABELS, APPOINTMENT_DURATIONS } from '@northwear/shared/constants';
import { Appointment, Order, Staff } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { computeSlots, bookAppointment, staffForSlot, formatWhen, sendAppointmentEmail, localDay } from '../services/appointments.js';
import { emitOrderUpdate } from '../services/events.js';

const DAY = 86_400_000;

export function appointmentView(a, { admin = false } = {}) {
  const staff = a.staff && typeof a.staff === 'object' && a.staff.title ? a.staff : null;
  const user = a.user && typeof a.user === 'object' && a.user.email ? a.user : null;
  return {
    id: String(a._id),
    type: a.type,
    typeLabel: APPOINTMENT_TYPE_LABELS[a.type],
    start: a.start,
    end: a.end,
    status: a.status,
    location: a.location,
    address: a.address?.line1 ? a.address : null,
    notes: a.notes || null,
    order: a.order ? { id: String(a.order._id || a.order), orderNo: a.order.orderNo || null } : null,
    staff: staff ? { id: String(staff._id), name: staff.user?.name || null, title: staff.title } : null,
    when: formatWhen(new Date(a.start)),
    ...(admin
      ? {
          customer: user
            ? { id: String(user._id), name: user.name, email: user.email, phone: user.phone || null, guest: false }
            : { name: a.guestContact?.name, phone: a.guestContact?.phone, email: a.guestContact?.email || null, guest: true },
          remindersSent: a.remindersSent || [],
          createdAt: a.createdAt,
        }
      : {}),
  };
}

const POPULATE = [
  { path: 'staff', select: 'title user', populate: { path: 'user', select: 'name' } },
  { path: 'order', select: 'orderNo' },
];

export async function slots(req, res) {
  return ok(res, await computeSlots(req.query));
}

export async function create(req, res) {
  const b = req.body;
  if (!req.user && !b.guest) throw AppError.badRequest('Tell us your name and phone number.', { 'guest.name': 'Tell us your name', 'guest.phone': 'Enter a phone number' });
  let order = null;
  if (b.order) {
    if (!req.user) throw AppError.unauthenticated();
    order = await Order.findOne({ _id: b.order, user: req.user._id });
    if (!order) throw AppError.notFound('We couldn’t find that order.');
  }
  const appt = await bookAppointment({ type: b.type, start: b.start, user: req.user?._id || null, guest: b.guest, notes: b.notes, address: b.address, order: order?._id });
  if (order) {
    if (['measurement', 'home_visit'].includes(b.type) || !order.appointment) order.appointment = appt._id;
    order.timeline.push({ status: order.status, note: `${APPOINTMENT_TYPE_LABELS[b.type]} booked for ${formatWhen(b.start)}.`, by: req.user._id });
    await order.save();
    emitOrderUpdate(String(order._id));
  }
  return created(res, appointmentView(await Appointment.findById(appt._id).populate(POPULATE).lean()));
}

export async function mine(req, res) {
  const list = await Appointment.find({ user: req.user._id }).sort({ start: -1 }).limit(50).populate(POPULATE).lean();
  const now = Date.now();
  const views = list.map((a) => appointmentView(a));
  return ok(res, {
    upcoming: views.filter((a) => new Date(a.end).getTime() >= now && ['pending', 'confirmed'].includes(a.status)).reverse(),
    past: views.filter((a) => !(new Date(a.end).getTime() >= now && ['pending', 'confirmed'].includes(a.status))),
  });
}

export async function cancelMine(req, res) {
  const a = await Appointment.findOne({ _id: req.params.id, user: req.user._id });
  if (!a) throw AppError.notFound('We couldn’t find that booking.');
  if (!['pending', 'confirmed'].includes(a.status)) throw AppError.conflict('This booking can’t be cancelled.');
  if (a.start.getTime() < Date.now()) throw AppError.conflict('This booking has already started.');
  a.status = 'cancelled';
  await a.save();
  return ok(res, appointmentView(await Appointment.findById(a._id).populate(POPULATE).lean()));
}

/* ───────────────────────── Admin ──────────────────────────── */
const ADMIN_POPULATE = [...POPULATE, { path: 'user', select: 'name email phone' }];

export async function adminList(req, res) {
  const q = req.query;
  const from = q.from ? new Date(`${q.from}T00:00:00+01:00`) : new Date(Date.parse(`${localDay(new Date())}T00:00:00+01:00`) - 7 * DAY);
  const to = q.to ? new Date(Date.parse(`${q.to}T00:00:00+01:00`) + DAY) : new Date(from.getTime() + 42 * DAY);
  const filter = { start: { $gte: from, $lt: to } };
  if (q.staff) filter.staff = q.staff;
  if (q.status) filter.status = q.status;
  if (q.type) filter.type = q.type;
  const list = await Appointment.find(filter).sort({ start: 1 }).limit(1000).populate(ADMIN_POPULATE).lean();
  return ok(res, list.map((a) => appointmentView(a, { admin: true })), { from, to });
}

export async function adminUpdate(req, res) {
  const a = await Appointment.findById(req.params.id);
  if (!a) throw AppError.notFound('We couldn’t find that booking.');
  const b = req.body;
  const moving = b.start && b.start.getTime() !== a.start.getTime();
  const restaffing = b.staff !== undefined && String(b.staff || '') !== String(a.staff || '');
  if (moving || (restaffing && b.staff)) {
    const start = b.start || a.start;
    const free = await staffForSlot(a.type, start, { ignoreLead: true, excludeId: a._id });
    const staffId = b.staff !== undefined ? b.staff : a.staff;
    const pick = staffId ? free.find((s) => String(s._id) === String(staffId)) : free[0];
    if (!pick) throw AppError.conflict('That person isn’t free at that time.', { staff: 'Not available' });
    a.staff = pick._id;
    if (moving) {
      a.start = start;
      a.end = new Date(start.getTime() + APPOINTMENT_DURATIONS[a.type] * 60_000);
      a.remindersSent = [];
    }
  } else if (restaffing) {
    a.staff = null;
  }
  if (b.status) a.status = b.status;
  if (b.notes !== undefined) a.notes = b.notes;
  try {
    await a.save();
  } catch (err) {
    if (err.code === 11000) throw AppError.conflict('That person was just booked at that time.', { staff: 'Not available' });
    throw err;
  }
  if (moving) await sendAppointmentEmail(a, 'appointmentConfirmed');
  return ok(res, appointmentView(await Appointment.findById(a._id).populate(ADMIN_POPULATE).lean(), { admin: true }));
}

/** Phone or walk-in bookings taken by staff. Lead time doesn't apply. */
export async function adminCreate(req, res) {
  const b = req.body;
  if (!b.guest) throw AppError.badRequest('Add the customer’s name and phone.', { 'guest.name': 'Required' });
  const appt = await bookAppointment({ type: b.type, start: b.start, guest: b.guest, notes: b.notes, address: b.address, ignoreLead: true });
  return created(res, appointmentView(await Appointment.findById(appt._id).populate(ADMIN_POPULATE).lean(), { admin: true }));
}

export async function staffList(_req, res) {
  const staff = await Staff.find({ active: true }).populate('user', 'name email').lean();
  return ok(res, staff.map((s) => ({ id: String(s._id), name: s.user?.name, title: s.title, skills: s.skills, photoUrl: s.photoUrl || null, availability: s.availability })));
}
