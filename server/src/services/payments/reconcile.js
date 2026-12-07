/**
 * Safety net for lost webhooks (runs every 5 minutes):
 *  - payments marked paid whose order step crashed are completed;
 *  - Paystack payments still pending after 10 minutes are checked server to
 *    server with Paystack's verify API (never on the browser's word).
 */
import logger from '../../config/logger.js';
import { Payment } from '../../models/index.js';
import { providerByName } from './providers.js';
import { fulfilPayment, completeFulfilment } from './fulfil.js';

const MIN = 60_000;

export async function reconcilePayments(now = Date.now()) {
  const stats = { completed: 0, verified: 0, abandoned: 0 };

  const half = await Payment.find({ status: 'success', 'metadata.fulfilledAt': { $exists: false }, purpose: { $in: ['order', 'enrolment', 'tryon_credits'] }, paidAt: { $lt: new Date(now - MIN) } }).limit(50);
  for (const p of half) {
    try {
      await completeFulfilment(p);
      stats.completed += 1;
    } catch (err) {
      logger.error({ err, ref: p.ref }, 'Could not complete a paid order');
    }
  }

  const pending = await Payment.find({
    status: 'pending',
    provider: 'paystack',
    createdAt: { $lt: new Date(now - 10 * MIN), $gt: new Date(now - 48 * 60 * MIN) },
  }).limit(50);
  for (const p of pending) {
    try {
      const v = await providerByName('paystack').verify(p.ref);
      if (v?.status === 'success') {
        await fulfilPayment({ ref: p.ref, amount: v.amount, currency: v.currency, paidAt: v.paidAt, raw: v.raw }, 'paystack');
        stats.verified += 1;
      } else if (['abandoned', 'failed'].includes(v?.status) && p.createdAt < new Date(now - 60 * MIN)) {
        await Payment.updateOne({ _id: p._id, status: 'pending' }, { status: v.status });
        stats.abandoned += 1;
      }
    } catch (err) {
      logger.warn({ err: err.message, ref: p.ref }, 'Payment verify failed; will retry');
    }
  }

  // Unpaid mock/abandoned checkouts older than two days are closed.
  const stale = await Payment.updateMany({ status: 'pending', createdAt: { $lt: new Date(now - 48 * 60 * MIN) } }, { status: 'abandoned' });
  stats.abandoned += stale.modifiedCount;
  if (stats.completed || stats.verified) logger.info(stats, 'Payments reconciled');
  return stats;
}
