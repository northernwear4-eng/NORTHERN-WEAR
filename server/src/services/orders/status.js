/**
 * Every order status change goes through here: timeline entry, guard rails,
 * real-time update for the tracking page, and the customer email.
 */
import { ORDER_STAGES, ORDER_STATUS_LABELS, ORDER_STATUS_DESCRIPTIONS } from '@northwear/shared/constants';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { User } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';
import { emitOrderUpdate } from '../events.js';
import { sendEmail } from '../email/mailer.js';

const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const stageIndex = (s) => ORDER_STAGES.indexOf(s);

/** Stages that need measurements before the scissors come out. */
const NEEDS_MEASUREMENTS = new Set(['cutting', 'sewing', 'fitting', 'finishing', 'ready', 'delivered']);

export function assertCanMove(order, status) {
  if (status === 'delivered' && order.balanceDue > 0)
    throw AppError.conflict(`${order.orderNo} still has ${naira(order.balanceDue)} to pay. Record the payment before handing it over.`, { status: 'Balance outstanding' });
  if (NEEDS_MEASUREMENTS.has(status) && order.items.some((i) => !i.measurementsSnapshot))
    throw AppError.conflict(`${order.orderNo} is still waiting for measurements. Record them before moving it to ${ORDER_STATUS_LABELS[status].toLowerCase()}.`, { status: 'Measurements missing' });
}

/**
 * @param order a hydrated Order document
 * @returns the saved order
 */
export async function changeStatus(order, status, { note, photos = [], by = null, notify = true } = {}) {
  if (order.status === status && !note && !photos.length) return order;
  assertCanMove(order, status);
  const from = order.status;
  order.status = status;
  order.timeline.push({ status, note, photos, by, at: new Date() });
  if (status === 'delivered') order.reviewRequestedAt = new Date();
  await order.save();
  emitOrderUpdate(String(order._id), { status, from });
  if (notify) await notifyCustomer(order, status, note);
  return order;
}

export async function notifyCustomer(order, status, note) {
  try {
    const user = await User.findById(order.user, 'name email notificationPrefs').lean();
    if (!user || user.notificationPrefs?.email?.orders === false) return;
    const url = `${env.CLIENT_URL}/account/orders/${order._id}`;
    const forward = stageIndex(status) >= 0;
    await sendEmail(order.contact?.email || user.email, 'orderStatus', {
      name: order.contact?.name || user.name,
      orderNo: order.orderNo,
      status,
      statusLabel: ORDER_STATUS_LABELS[status],
      description: ORDER_STATUS_DESCRIPTIONS[status],
      note,
      url,
      balanceDue: status === 'ready' && order.balanceDue > 0 ? naira(order.balanceDue) : null,
      reviewUrl: status === 'delivered' ? `${url}?review=1` : null,
      pickup: order.delivery?.method !== 'delivery',
      forward,
    });
  } catch (err) {
    logger.error({ err, order: order.orderNo }, 'Order status email failed');
  }
}
