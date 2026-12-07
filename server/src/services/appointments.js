/**
 * Booking slots = business hours ∩ staff availability − existing bookings.
 * Times are computed in Kano time (UTC+1, no daylight saving) and stored in UTC.
 */
import { APPOINTMENT_DURATIONS, APPOINTMENT_TYPE_LABELS, BUSINESS_TZ, BUSINESS_UTC_OFFSET_MIN, ERROR_CODES } from '@northwear/shared/constants';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { Appointment, Staff, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { getSetting } from './settings.js';
import { readSetting } from './siteSettings.js';
import { sendEmail } from './email/mailer.js';

const STEP_MIN = 30;
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const OFFSET = BUSINESS_UTC_OFFSET_MIN * MIN;
/** Travel time kept free either side of a home visit. */
const TRAVEL_MIN = 30;
const ACTIVE = ['pending', 'confirmed'];

const toMinutes = (hhmm = '00:00') => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};
const toHhmm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** 'YYYY-MM-DD' in Kano for a Date. */
export const localDay = (date) => new Date(date.getTime() + OFFSET).toISOString().slice(0, 10);
/** Kano wall-clock day + minutes → UTC Date. */
const atLocal = (day, mins) => new Date(Date.parse(`${day}T00:00:00.000Z`) + mins * MIN - OFFSET);
const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00.000Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (day) => new Date(`${day}T00:00:00.000Z`).getUTCDay();
const localMinutes = (date) => {
  const d = new Date(date.getTime() + OFFSET);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};

const leadMinutes = (type) => (type === 'home_visit' ? 24 * 60 : 120);
const padFor = (type) => (type === 'home_visit' ? TRAVEL_MIN : 0);

/** Formats a booking time for people: "Thursday 12 March, 10:30". */
export const formatWhen = (date) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TZ, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);

async function loadContext(rangeStart, rangeEnd, excludeId = null) {
  const [hours, staff, booked] = await Promise.all([
    readSetting('hours'),
    Staff.find({ active: true }, 'availability user title').lean(),
    Appointment.find({ ...(excludeId ? { _id: { $ne: excludeId } } : {}), status: { $in: ACTIVE }, start: { $lt: new Date(rangeEnd.getTime() + DAY) }, end: { $gt: new Date(rangeStart.getTime() - DAY) } }, 'staff start end type').lean(),
  ]);
  const busy = new Map();
  for (const a of booked) {
    if (!a.staff) continue;
    const pad = padFor(a.type) * MIN;
    const list = busy.get(String(a.staff)) || [];
    list.push([a.start.getTime() - pad, a.end.getTime() + pad]);
    busy.set(String(a.staff), list);
  }
  return { hours, staff, busy };
}

/** Staff free for a whole appointment starting at `start` (local day/minutes given). */
function freeStaff(ctx, { day, mins, type }) {
  const wd = weekday(day);
  const open = ctx.hours.find((h) => h.day === wd);
  const duration = APPOINTMENT_DURATIONS[type];
  if (!open || mins < toMinutes(open.open) || mins + duration > toMinutes(open.close)) return [];
  const s = atLocal(day, mins).getTime() - padFor(type) * MIN;
  const e = atLocal(day, mins + duration).getTime() + padFor(type) * MIN;
  return ctx.staff.filter(
    (st) =>
      st.availability.some((a) => a.day === wd && toMinutes(a.start) <= mins && toMinutes(a.end) >= mins + duration) &&
      !(ctx.busy.get(String(st._id)) || []).some(([bs, be]) => bs < e && be > s)
  );
}

export async function computeSlots({ type, from, days }) {
  const duration = APPOINTMENT_DURATIONS[type];
  const today = localDay(new Date());
  const startDay = from && from > today ? from : today;
  const rangeStart = atLocal(startDay, 0);
  const rangeEnd = new Date(rangeStart.getTime() + days * DAY);
  const ctx = await loadContext(rangeStart, rangeEnd);
  const earliest = Date.now() + leadMinutes(type) * MIN;

  const out = [];
  for (let i = 0; i < days; i += 1) {
    const day = addDays(startDay, i);
    const open = ctx.hours.find((h) => h.day === weekday(day));
    const slots = [];
    if (open) {
      for (let m = toMinutes(open.open); m + duration <= toMinutes(open.close); m += STEP_MIN) {
        const start = atLocal(day, m);
        if (start.getTime() < earliest) continue;
        const free = freeStaff(ctx, { day, mins: m, type });
        if (free.length) slots.push({ start: start.toISOString(), time: toHhmm(m), available: free.length });
      }
    }
    out.push({ date: day, weekday: weekday(day), open: open ? { from: open.open, to: open.close } : null, slots });
  }
  return { type, duration, timezone: BUSINESS_TZ, days: out };
}

/** Throws a friendly 409 if nobody can take this booking. Returns free staff, least busy first. */
export async function staffForSlot(type, start, { ignoreLead = false, excludeId = null } = {}) {
  const day = localDay(start);
  const mins = localMinutes(start);
  const slotErr = (msg) => new AppError(409, ERROR_CODES.SLOT_TAKEN, msg, { start: msg });
  if (mins % STEP_MIN !== 0) throw slotErr('Please pick one of the times shown.');
  if (!ignoreLead && start.getTime() < Date.now() + leadMinutes(type) * MIN)
    throw slotErr(type === 'home_visit' ? 'Home visits need at least a day’s notice. Please pick a later time.' : 'That time is too soon. Please pick a later time.');
  const ctx = await loadContext(atLocal(day, 0), atLocal(day, 24 * 60), excludeId);
  const free = freeStaff(ctx, { day, mins, type });
  if (!free.length) throw slotErr('Someone has just booked that time. Please pick another.');
  const load = (st) => (ctx.busy.get(String(st._id)) || []).length;
  return free.sort((a, b) => load(a) - load(b));
}

/**
 * Books a slot, assigning the least busy free staff member. The unique slotKey
 * index catches two people booking the same staff member at the same moment.
 */
export async function bookAppointment({ type, start, user = null, guest, notes, address, order = null, status = 'confirmed', ignoreLead = false, notify = true }) {
  const candidates = await staffForSlot(type, start, { ignoreLead });
  const end = new Date(start.getTime() + APPOINTMENT_DURATIONS[type] * MIN);
  const location = type === 'home_visit' ? 'Your address' : await workshopAddress();
  let appointment = null;
  for (const st of candidates) {
    try {
      appointment = await Appointment.create({ type, start, end, user, guestContact: user ? undefined : guest, staff: st._id, notes, address, order, status, location });
      break;
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  if (!appointment) throw new AppError(409, ERROR_CODES.SLOT_TAKEN, 'Someone has just booked that time. Please pick another.', { start: 'Taken' });
  if (notify) await sendAppointmentEmail(appointment, 'appointmentConfirmed');
  return appointment;
}

export async function workshopAddress() {
  const biz = await getSetting('business', {});
  return biz.address || `North Wear Workshop, ${biz.city || 'Kano'}`;
}

/** Sends confirmation/reminder emails to the account holder or the guest (if they gave an email). */
export async function sendAppointmentEmail(appt, template, extra = {}) {
  try {
    let to = appt.guestContact?.email;
    let name = appt.guestContact?.name;
    if (appt.user) {
      const u = await User.findById(appt.user, 'email name notificationPrefs').lean();
      if (!u) return;
      to = u.email;
      name = u.name;
    }
    if (!to) return; // guests without email get a call/WhatsApp from the team
    const staff = appt.staff ? await Staff.findById(appt.staff).populate('user', 'name').lean() : null;
    await sendEmail(to, template, {
      name,
      typeLabel: APPOINTMENT_TYPE_LABELS[appt.type],
      when: formatWhen(appt.start),
      location: appt.type === 'home_visit' ? [appt.address?.line1, appt.address?.city].filter(Boolean).join(', ') : appt.location,
      staffName: staff?.user?.name,
      url: `${env.CLIENT_URL}/${appt.user ? 'account/appointments' : 'book'}`,
      ...extra,
    });
  } catch (err) {
    logger.error({ err, id: String(appt._id) }, 'Appointment email failed');
  }
}

/** Runs every 10 minutes: 24-hour and 2-hour reminders, each sent once. */
export async function sendDueReminders(now = new Date()) {
  let sent = 0;
  for (const [key, hours] of [['24h', 24], ['2h', 2]]) {
    const due = await Appointment.find({
      status: 'confirmed',
      remindersSent: { $ne: key },
      start: { $gt: now, $lte: new Date(now.getTime() + hours * 60 * MIN) },
      // A booking made inside the window has just had its confirmation; skip the 24h nudge.
      ...(key === '24h' ? { createdAt: { $lt: new Date(now.getTime() - 60 * MIN) } } : {}),
    }).lean();
    for (const a of due) {
      const claimed = await Appointment.updateOne({ _id: a._id, remindersSent: { $ne: key } }, { $addToSet: { remindersSent: key } });
      if (!claimed.modifiedCount) continue;
      if (key === '24h' && a.start.getTime() - now.getTime() <= 2 * 60 * MIN) continue;
      await sendAppointmentEmail(a, 'appointmentReminder', { lead: key === '24h' ? 'tomorrow' : 'in two hours' });
      sent += 1;
    }
  }
  return sent;
}
