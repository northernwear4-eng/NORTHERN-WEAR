import env from '../config/env.js';
import logger from '../config/logger.js';
import { Payment, Order, MeasurementProfile } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { startCheckout, startBalancePayment } from '../services/orders/checkout.js';
import { activeProvider, providerByName, mock } from '../services/payments/providers.js';
import { handleWebhook } from '../services/payments/fulfil.js';
import { cartView } from './cart.controller.js';
import { profileView } from './account.controller.js';

/** Everything the checkout page needs in one request, pre-filled from the account. */
export async function checkoutInfo(req, res) {
  const u = req.user;
  const [cart, profiles, lastOrder] = await Promise.all([
    cartView({ user: u._id }),
    MeasurementProfile.find({ user: u._id }).sort({ isDefault: -1, updatedAt: -1 }).lean(),
    Order.findOne({ user: u._id }, 'contact delivery').sort({ createdAt: -1 }).lean(),
  ]);
  const provider = activeProvider();
  return ok(res, {
    cart,
    contact: { name: lastOrder?.contact?.name || u.name, email: lastOrder?.contact?.email || u.email, phone: lastOrder?.contact?.phone || u.phone || '' },
    lastDelivery: lastOrder?.delivery?.method === 'delivery' ? lastOrder.delivery : null,
    profiles: profiles.map(profileView),
    payment: { provider: provider.name, publicKey: provider.publicKey || null },
  });
}

export async function checkout(req, res) {
  return created(res, await startCheckout(req.user, req.body));
}

export async function payBalance(req, res) {
  return created(res, await startBalancePayment(req.user, req.params.id));
}

async function ownPayment(req) {
  const p = await Payment.findOne({ ref: req.params.ref, user: req.user._id });
  if (!p) throw AppError.notFound('We couldn’t find that payment.');
  return p;
}

const paymentView = (p) => ({
  ref: p.ref,
  status: p.status,
  amount: p.amount,
  currency: p.currency,
  kind: p.metadata?.kind,
  paidAt: p.paidAt || null,
  // The order exists only once the webhook has been processed.
  order: p.metadata?.fulfilledAt && p.targetId && p.purpose === 'order' ? { id: String(p.targetId), orderNo: p.metadata.orderNo } : null,
  // Academy fees: the enrolment is active once the webhook has been processed.
  credits: p.metadata?.fulfilledAt && p.purpose === 'tryon_credits' ? { added: p.metadata.credits } : null,
  enrollment: p.metadata?.fulfilledAt && p.purpose === 'enrolment' ? { id: String(p.targetId), programme: p.metadata.programme, cohort: p.metadata.cohort } : null,
});

/** Polled by the confirmation page while the webhook lands. */
export async function paymentStatus(req, res) {
  return ok(res, paymentView(await ownPayment(req)));
}

/** The customer closed the payment window. Purely cosmetic: a late success still counts. */
export async function cancelPayment(req, res) {
  const p = await ownPayment(req);
  if (p.status === 'pending') await Payment.updateOne({ _id: p._id, status: 'pending' }, { status: 'abandoned' });
  return ok(res, paymentView(await ownPayment(req)));
}

/**
 * Development only: the mock payment sheet's "Pay" button. It builds a signed,
 * Paystack-shaped event and sends it through the real webhook handler.
 */
export async function mockComplete(req, res) {
  if (env.paymentProvider !== 'mock') throw AppError.notFound();
  const p = await ownPayment(req);
  if (p.provider !== 'mock') throw AppError.badRequest('This payment is not a test payment.');
  if (req.body?.outcome === 'failed') {
    if (p.status !== 'success') await Payment.updateOne({ _id: p._id }, { status: 'failed', 'metadata.failure': 'Declined (test card)' });
  } else {
    const { raw, headers } = mock.signedEvent(p);
    await handleWebhook(mock, raw, headers);
  }
  return ok(res, paymentView(await ownPayment(req)));
}

/** POST /api/v1/webhooks/paystack: raw body, signature verified before anything is read. */
export async function paystackWebhook(req, res) {
  const provider = providerByName('paystack');
  if (!env.PAYSTACK_SECRET_KEY) throw AppError.notFound();
  try {
    const result = await handleWebhook(provider, req.body, req.headers);
    return res.status(200).json({ success: true, data: { received: true, ...(result?.duplicate ? { duplicate: true } : {}) } });
  } catch (err) {
    if (err.status === 401 || err.status === 400) throw err;
    // Anything else: 500 so Paystack retries (fulfilment is idempotent).
    logger.error({ err }, 'Paystack webhook processing failed');
    throw err;
  }
}
