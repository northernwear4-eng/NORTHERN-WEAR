/**
 * Checkout: reprice the bag, snapshot everything the order needs, create a
 * pending Payment and hand the customer to the payment provider. No order
 * exists until the provider's signed webhook says the money arrived.
 */
import crypto from 'node:crypto';
import { computeOrderTotals } from '@northwear/shared/pricing';
import { ERROR_CODES } from '@northwear/shared/constants';
import env from '../../config/env.js';
import { Cart, MeasurementProfile, Payment, Order } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';
import { activeProvider } from '../payments/providers.js';
import { staffForSlot } from '../appointments.js';
import { loadCatalogue, priceLine, lineLabels, orderSettings } from './pricing.js';

export const newRef = (prefix = 'NW') => `${prefix}_${Date.now().toString(36).toUpperCase()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

export const snapshotProfile = (p) =>
  p ? { id: String(p._id), label: p.label, unit: p.unit, gender: p.gender, values: p.values || {}, source: p.source, takenAt: p.updatedAt } : null;

export async function startCheckout(user, input) {
  const cart = await Cart.findOne({ user: user._id }).lean();
  if (!cart?.items?.length) throw AppError.badRequest('Your bag is empty.');

  const choices = new Map(input.measurements.map((m) => [m.itemId, m]));
  const missing = cart.items.filter((i) => !choices.has(String(i._id)));
  if (missing.length || choices.size !== cart.items.length)
    throw new AppError(409, 'CART_CHANGED', 'Your bag changed in another tab. We’ve refreshed it: please check and pay again.');

  const profileIds = input.measurements.filter((m) => m.mode === 'profile').map((m) => m.profile);
  const profiles = new Map(
    (await MeasurementProfile.find({ _id: { $in: profileIds }, user: user._id }).lean()).map((p) => [String(p._id), p])
  );
  const { styles, fabrics } = await loadCatalogue(cart.items);
  const settings = await orderSettings();

  const lines = cart.items.map((item, i) => {
    const choice = choices.get(String(item._id));
    const style = styles.get(String(item.style));
    let priced;
    try {
      priced = priceLine({ style, fabric: item.fabric, selections: item.selections, monogram: item.monogram });
    } catch (err) {
      err.fields = { [`items.${i}`]: err.message };
      throw err;
    }
    const profile = choice.mode === 'profile' ? profiles.get(choice.profile) : null;
    if (choice.mode === 'profile' && !profile)
      throw AppError.badRequest('Choose one of your measurement profiles.', { [`measurements.${i}.profile`]: 'Choose a profile' });
    const fabric = priced.fabric ? fabrics.get(priced.fabric) : null;
    return {
      cartItemId: String(item._id),
      style: String(style._id),
      styleName: style.name,
      styleImage: style.images?.[0]?.url,
      fabric: priced.fabric,
      fabricName: fabric?.name,
      selections: priced.selections,
      selectionLabels: lineLabels(style, priced.selections),
      monogram: priced.monogram,
      measurementProfile: profile ? String(profile._id) : null,
      measurementsSnapshot: snapshotProfile(profile),
      measurementMode: choice.mode,
      qty: item.qty,
      unitPrice: priced.unitPrice,
      lineTotal: priced.unitPrice * item.qty,
      tryOnJob: item.tryOnJob ? String(item.tryOnJob) : null,
      turnaroundDays: style.turnaroundDays || 14,
    };
  });

  const totals = computeOrderTotals({ items: lines, delivery: input.delivery, paymentPlan: input.paymentPlan, ...settings });
  if (input.expectedTotal !== undefined && Math.round(input.expectedTotal) !== totals.total)
    throw new AppError(409, ERROR_CODES.PRICE_CHANGED, 'A price changed while you were checking out. Please look over the new total before paying.');

  // A measurement visit is booked when the payment lands; make sure the time is still free now.
  if (input.visit) await staffForSlot(input.visit.type, input.visit.start);

  const ref = newRef();
  const draft = {
    items: lines,
    contact: input.contact,
    delivery: input.delivery,
    visit: input.visit ? { type: input.visit.type, start: input.visit.start.toISOString() } : null,
    notes: input.notes,
    paymentPlan: input.paymentPlan,
    totals,
  };
  return createPayment({ user, ref, amount: totals.dueNow, email: input.contact.email, metadata: { kind: 'order', email: input.contact.email, draft } });
}

/** Balance payment for an order (shown when the garment is ready). */
export async function startBalancePayment(user, orderId) {
  const order = await Order.findOne({ _id: orderId, user: user._id }).lean();
  if (!order) throw AppError.notFound('We couldn’t find that order.');
  if (order.status === 'cancelled') throw AppError.badRequest('This order was cancelled.');
  if (!(order.balanceDue > 0)) throw AppError.badRequest('This order is already paid in full.');
  return createPayment({
    user,
    ref: newRef(),
    amount: order.balanceDue,
    email: order.contact?.email || user.email,
    metadata: { kind: 'balance', email: order.contact?.email || user.email, orderId: String(order._id), orderNo: order.orderNo },
    targetId: order._id,
  });
}

/**
 * Creates the pending Payment and opens it with the provider. Nothing is
 * fulfilled here: that waits for the provider's signed webhook.
 * `returnPath` is where Paystack sends the browser back to (with ?ref=).
 */
export async function createPayment({ user, ref = newRef(), amount, email, metadata, targetId, purpose = 'order', returnPath = '/checkout/complete' }) {
  const provider = activeProvider();
  const payment = await Payment.create({ user: user._id, ref, provider: provider.name, purpose, amount, metadata, targetId });
  try {
    const init = await provider.initialize({
      ref,
      amount,
      email,
      metadata: { ref, kind: metadata.kind, userId: String(user._id) },
      callbackUrl: `${env.CLIENT_URL}${returnPath}?ref=${encodeURIComponent(ref)}`,
    });
    return { ref, amount, currency: 'NGN', email, provider: provider.name, publicKey: provider.publicKey, accessCode: init.accessCode, authorizationUrl: init.authorizationUrl };
  } catch (err) {
    await Payment.updateOne({ _id: payment._id }, { status: 'failed', 'metadata.failure': err.detail || err.message });
    throw err;
  }
}
