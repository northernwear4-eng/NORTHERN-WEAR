/**
 * Putting tailors on an order. Every change is logged with who made it and
 * when, so the order page can say "With Musa Bello since Tue 8 Dec, 10:14",
 * and anyone newly put on the work gets an email. The admin bell picks up the
 * same log entries (see desk.controller).
 */
import { ORDER_STATUS_LABELS } from '@northwear/shared/constants';
import { isTailored } from '@northwear/shared/pricing';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Staff, User } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';
import { sendEmail } from '../email/mailer.js';
import { lineName } from './serialize.js';

const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' });
const kanoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Promised dates are whole days: 14 Dec at noon and 14 Dec at midnight are the same promise. */
const sameDay = (a, b) => (a ? kanoDay.format(new Date(a)) : null) === (b ? kanoDay.format(new Date(b)) : null);

/**
 * Applies a new list of tailors to a hydrated order and records the difference.
 * Doesn't save: the caller saves once with any other changes.
 * @returns {string[]} ids of staff who are newly on the work
 */
export async function setAssignedStaff(order, staffIds, by) {
  const next = [...new Set(staffIds.map(String))];
  const found = await Staff.countDocuments({ _id: { $in: next }, active: true });
  if (found !== next.length) throw AppError.badRequest('Choose from the active team.', { assignedStaff: 'Unknown staff member' });

  const before = new Set((order.assignedStaff || []).map(String));
  const added = next.filter((id) => !before.has(id));
  const removed = [...before].filter((id) => !next.includes(id));
  const at = new Date();
  for (const staff of removed) order.activity.push({ type: 'unassigned', staff, by, at });
  for (const staff of added) order.activity.push({ type: 'assigned', staff, by, at });
  order.assignedStaff = next;
  return added;
}

/** Records a change to the promised date. Doesn't save. */
export function setDueDate(order, dueDate, by) {
  if (sameDay(order.dueDate, dueDate)) return;
  order.dueDate = dueDate;
  order.activity.push({ type: 'due_date', dueDate: dueDate || undefined, by, at: new Date() });
}

/**
 * Emails each newly assigned tailor. Nobody is emailed about work they gave
 * themselves. Failures are logged, never thrown: the assignment already stands.
 */
export async function notifyAssigned(order, staffIds, byUserId) {
  if (!staffIds.length) return;
  try {
    const [staff, by] = await Promise.all([
      Staff.find({ _id: { $in: staffIds } }, 'user title').populate('user', 'name email').lean(),
      User.findById(byUserId, 'name').lean(),
    ]);
    const tailored = order.items.filter(isTailored);
    const data = {
      orderNo: order.orderNo,
      assignedBy: by?.name || 'The workshop',
      customer: order.contact?.name || 'A customer',
      items: (tailored.length ? tailored : order.items).map((i) => `${i.qty > 1 ? `${i.qty} × ` : ''}${lineName(i)}`),
      stage: ORDER_STATUS_LABELS[order.status],
      dueDate: order.dueDate ? dayFmt.format(order.dueDate) : null,
      measurementsNeeded: tailored.some((i) => !i.measurementsSnapshot),
      // null: all our own cloth. Otherwise whether the customer's fabric has reached us.
      ownFabric: tailored.some((i) => i.ownFabric) ? (tailored.every((i) => !i.ownFabric || i.ownFabric.receivedAt) ? 'received' : 'awaited') : null,
      customerNotes: order.customerNotes || null,
      url: `${env.CLIENT_URL}/admin/orders/${order._id}`,
    };
    await Promise.all(
      staff
        .filter((s) => s.user?.email && String(s.user._id) !== String(byUserId))
        .map((s) => sendEmail(s.user.email, 'orderAssigned', { ...data, name: s.user.name }))
    );
  } catch (err) {
    logger.error({ err, order: order.orderNo }, 'Assignment email failed');
  }
}
