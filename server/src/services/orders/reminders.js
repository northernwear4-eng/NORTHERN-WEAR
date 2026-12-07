/** Daily: nudge customers whose paid orders are waiting on measurements (up to 3 times). */
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Order, User } from '../../models/index.js';
import { sendEmail } from '../email/mailer.js';

const DAY = 86_400_000;
const MAX = 3;

export async function sendMeasurementReminders(now = Date.now()) {
  const due = await Order.find({
    status: 'awaiting_measurements',
    appointment: null,
    'measurementReminders.count': { $not: { $gte: MAX } },
    $or: [
      { 'measurementReminders.lastAt': null, createdAt: { $lt: new Date(now - 2 * DAY) } },
      { 'measurementReminders.lastAt': { $lt: new Date(now - 3 * DAY) } },
    ],
  }).limit(200);
  let sent = 0;
  for (const order of due) {
    try {
      const user = await User.findById(order.user, 'name email notificationPrefs').lean();
      if (!user) continue;
      const count = (order.measurementReminders?.count || 0) + 1;
      order.measurementReminders = { count, lastAt: new Date(now) };
      await order.save();
      if (user.notificationPrefs?.email?.orders === false) continue;
      await sendEmail(order.contact?.email || user.email, 'measurementReminder', {
        name: order.contact?.name || user.name,
        orderNo: order.orderNo,
        count,
        url: `${env.CLIENT_URL}/account/orders/${order._id}?measurements=1`,
        bookUrl: `${env.CLIENT_URL}/book?type=measurement&order=${order._id}`,
      });
      sent += 1;
    } catch (err) {
      logger.error({ err, order: order.orderNo }, 'Measurement reminder failed');
    }
  }
  return sent;
}
