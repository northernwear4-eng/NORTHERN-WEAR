/**
 * The only place money changes state. Called with a provider event whose
 * signature has already been verified (webhook), or by the reconciliation job
 * after a server-to-server verify call. Safe to run twice for the same ref.
 */
import { ERROR_CODES, APPOINTMENT_TYPE_LABELS } from '@northwear/shared/constants';
import { isTailored } from '@northwear/shared/pricing';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Payment, Order, Cart, User, nextSeq } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';
import { emitOrderUpdate, emitPaymentUpdate } from '../events.js';
import { sendEmail } from '../email/mailer.js';
import { bookAppointment, formatWhen } from '../appointments.js';
import { fulfilAcademyPayment } from '../academy/enrolment.js';
import { takeStock } from '../market/index.js';
import { readSetting } from '../siteSettings.js';
import { markRequestsOrdered } from '../orders/styleRequests.js';

const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const DAY = 86_400_000;
/** Days to pack and hand over a Market-only order. */
const MARKET_PACKING_DAYS = 2;

/** Handles a raw webhook request for a provider. Throws 401 on a bad signature. */
export async function handleWebhook(provider, raw, headers) {
  if (!raw?.length || !provider.verifySignature(raw, headers)) {
    throw new AppError(401, 'INVALID_SIGNATURE', 'Signature check failed.');
  }
  let event;
  try {
    event = provider.parseEvent(raw);
  } catch {
    throw AppError.badRequest('Unreadable event.');
  }
  if (event.type === 'charge.success') return fulfilPayment(event, provider.name);
  return { ignored: event.type };
}

export async function fulfilPayment(event, providerName) {
  const payment = await Payment.findOne({ ref: event.ref });
  if (!payment) {
    logger.warn({ ref: event.ref }, 'Payment event for an unknown reference');
    return { ignored: 'unknown_ref' };
  }
  if (payment.provider !== providerName) return { ignored: 'provider_mismatch' };

  if (payment.status !== 'success') {
    const paidKobo = Math.round(event.amount * 100);
    if (paidKobo !== Math.round(payment.amount * 100) || (event.currency || 'NGN') !== payment.currency) {
      await Payment.updateOne({ _id: payment._id, status: { $ne: 'success' } }, { status: 'failed', raw: event.raw, 'metadata.failure': `amount mismatch: got ${event.amount} ${event.currency}` });
      logger.error({ ref: payment.ref, expected: payment.amount, got: event.amount }, 'Payment amount mismatch');
      emitPaymentUpdate(payment.ref, { status: 'failed' });
      return { error: ERROR_CODES.PAYMENT_MISMATCH };
    }
    // Atomic claim: only one webhook delivery wins.
    const claimed = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $ne: 'success' } },
      { $set: { status: 'success', paidAt: event.paidAt || new Date(), raw: event.raw } },
      { new: true }
    );
    if (!claimed) return { duplicate: true };
    return completeFulfilment(claimed);
  }
  // Already paid: finish the job if an earlier attempt crashed half-way.
  if (!payment.metadata?.fulfilledAt) return completeFulfilment(payment);
  return { duplicate: true };
}

/**
 * Creates the order, applies an order balance, or applies academy fees.
 * Idempotent: Order.paymentRef / Order.paymentRefs / Enrollment.paymentRefs.
 */
export async function completeFulfilment(payment) {
  const kind = payment.metadata?.kind;
  if (kind === 'enrolment' || kind === 'instalment') {
    const enrollment = await fulfilAcademyPayment(payment);
    await Payment.updateOne({ _id: payment._id }, { $set: { targetId: enrollment._id, 'metadata.fulfilledAt': new Date() } });
    emitPaymentUpdate(payment.ref, { status: 'success', enrollmentId: String(enrollment._id) });
    return { enrollment };
  }
  if (kind === 'credits') {
    const balance = await addCredits(payment);
    await Payment.updateOne({ _id: payment._id }, { $set: { targetId: payment.user, 'metadata.fulfilledAt': new Date() } });
    emitPaymentUpdate(payment.ref, { status: 'success', credits: payment.metadata.credits, balance });
    return { credits: payment.metadata.credits, balance };
  }
  let order;
  if (kind === 'order') order = await createOrder(payment);
  else if (kind === 'balance') order = await applyBalance(payment);
  else return { ignored: 'unknown_kind' };

  await Payment.updateOne({ _id: payment._id }, { $set: { targetId: order._id, 'metadata.fulfilledAt': new Date(), 'metadata.orderNo': order.orderNo } });
  emitPaymentUpdate(payment.ref, { status: 'success', orderId: String(order._id) });
  emitOrderUpdate(String(order._id), { payment: payment.ref });
  return { order };
}

/** Adds a pack's try-ons to the account, once per payment reference. */
async function addCredits(payment) {
  const credits = Number(payment.metadata?.credits) || 0;
  const res = await User.updateOne({ _id: payment.user, tryOnCreditRefs: { $ne: payment.ref } }, { $inc: { tryOnCredits: credits }, $push: { tryOnCreditRefs: payment.ref } });
  const user = await User.findById(payment.user, 'name email tryOnCredits').lean();
  if (res.modifiedCount && user) {
    await sendEmail(payment.metadata?.email || user.email, 'creditsAdded', {
      name: user.name,
      credits,
      balance: user.tryOnCredits,
      amount: naira(payment.amount),
      ref: payment.ref,
      url: `${env.CLIENT_URL}/try-on`,
    });
  }
  return user?.tryOnCredits ?? 0;
}

async function createOrder(payment) {
  const existing = await Order.findOne({ paymentRef: payment.ref });
  if (existing) return existing;

  const d = payment.metadata.draft;
  const paidAt = payment.paidAt || new Date();
  // Market products come off the shelf; only workshop lines (garments, sewn cloth) wait for measurements and the bench.
  const tailored = d.items.filter(isTailored);
  const marketOnly = tailored.length === 0;
  const awaiting = tailored.some((i) => !i.measurementsSnapshot);
  const status = awaiting ? 'awaiting_measurements' : 'received';
  const longest = Math.max(MARKET_PACKING_DAYS, ...tailored.map((i) => i.turnaroundDays || 14));
  const visitNote = d.visit ? ` Measurement visit booked for ${formatWhen(new Date(d.visit.start))}.` : '';
  const fabricNote = d.items.some((i) => i.ownFabric) ? ' We’ll start cutting once your fabric reaches us.' : '';

  let order;
  try {
    order = await Order.create({
      orderNo: `NW-${await nextSeq('order')}`,
      user: payment.user,
      items: d.items.map(({ cartItemId: _c, ...i }) => i),
      subtotal: d.totals.subtotal,
      deliveryFee: d.totals.deliveryFee,
      discount: d.totals.discount,
      total: d.totals.total,
      paymentPlan: d.paymentPlan,
      amountPaid: payment.amount,
      balanceDue: Math.max(0, d.totals.total - payment.amount),
      status,
      timeline: [
        {
          status,
          at: paidAt,
          note: `Order placed. ${naira(payment.amount)} paid${d.paymentPlan === 'deposit' ? ' as a deposit' : ''}.${awaiting ? ' We need your measurements before cutting.' : ''}${marketOnly ? ' We’re packing your items.' : ''}${visitNote}${fabricNote}`,
        },
      ],
      contact: d.contact,
      delivery: d.delivery,
      customerNotes: d.notes,
      dueDate: new Date(paidAt.getTime() + longest * DAY),
      paymentRef: payment.ref,
      paymentRefs: [payment.ref],
    });
  } catch (err) {
    if (err.code === 11000) return Order.findOne({ paymentRef: payment.ref }); // a parallel run won
    throw err;
  }

  // Market goods leave the shelf now. A shortfall never blocks a paid order: the team is told to sort it.
  const short = await takeStock(d.items);
  if (short.length) {
    order.internalNotes.push({ text: `Sold beyond the stock we had: ${short.join(', ')}. Check the shelf and call the customer if anything is missing.` });
    await order.save();
  }

  // Booked visit: try the chosen slot; if it went in the meantime, the team calls to rearrange.
  if (d.visit) {
    try {
      const appt = await bookAppointment({
        type: d.visit.type,
        start: new Date(d.visit.start),
        user: payment.user,
        order: order._id,
        address: d.visit.type === 'home_visit' ? d.delivery?.address : undefined,
        notes: `Measurements for ${order.orderNo}`,
        ignoreLead: true,
        notify: false,
      });
      order.appointment = appt._id;
      await order.save();
    } catch (err) {
      logger.warn({ err: err.message, order: order.orderNo }, 'Visit slot no longer free; team to rearrange');
      order.internalNotes.push({ text: `Customer chose a ${APPOINTMENT_TYPE_LABELS[d.visit.type]} at ${formatWhen(new Date(d.visit.start))} but the slot was taken at payment time. Call to rebook.` });
      await order.save();
    }
  }

  await Cart.updateOne({ user: payment.user }, { $pull: { items: { _id: { $in: d.items.map((i) => i.cartItemId) } } } });
  await markRequestsOrdered(order);
  await sendOrderConfirmation(order, payment);
  return order;
}

async function applyBalance(payment) {
  const orderId = payment.metadata.orderId;
  const res = await Order.updateOne(
    { _id: orderId, paymentRefs: { $ne: payment.ref } },
    {
      $inc: { amountPaid: payment.amount, balanceDue: -payment.amount },
      $push: { paymentRefs: payment.ref },
    }
  );
  const order = await Order.findById(orderId);
  if (res.modifiedCount && order) {
    order.timeline.push({ status: order.status, note: `Balance of ${naira(payment.amount)} paid. Thank you.`, at: payment.paidAt || new Date() });
    if (order.balanceDue < 0) order.balanceDue = 0;
    await order.save();
    const user = await User.findById(order.user, 'email name').lean();
    await sendEmail(order.contact?.email || user?.email, 'paymentReceived', {
      name: order.contact?.name || user?.name,
      orderNo: order.orderNo,
      amount: naira(payment.amount),
      ref: payment.ref,
      url: `${env.CLIENT_URL}/account/orders/${order._id}`,
    });
  }
  if (!order) throw new Error(`Balance payment ${payment.ref} for a missing order ${orderId}`);
  return order;
}

/** What the customer needs to get their own fabric to us, for the confirmation email (null when there's none). */
async function ownFabricBrief(order) {
  const lines = order.items.filter((i) => i.ownFabric);
  if (!lines.length) return null;
  const business = await readSetting('business');
  return {
    items: lines.map((i) => `${i.styleName}: ${i.ownFabric.description}${i.ownFabric.yards ? ` (${i.ownFabric.yards} yards)` : ''}`),
    courier: lines.some((i) => i.ownFabric.handover === 'courier'),
    address: business.address,
    phone: business.phone,
  };
}

async function sendOrderConfirmation(order, payment) {
  try {
    await sendEmail(order.contact.email, 'orderConfirmation', {
      ownFabric: await ownFabricBrief(order),
      name: order.contact.name,
      orderNo: order.orderNo,
      items: order.items.map((i) => ({ name: i.kind === 'product' ? (i.sewing ? `${i.sewing.styleName} in ${i.productName}` : i.productName) : i.styleName, fabric: i.kind === 'product' ? [i.variantLabel, i.sewing && `${i.qty} ${i.unit || 'yard'}s, sewn to measure`].filter(Boolean).join(' · ') : i.ownFabric ? 'In your own fabric' : i.fabricName, qty: i.qty, price: naira(i.lineTotal) })),
      total: naira(order.total),
      paid: naira(payment.amount),
      balance: order.balanceDue > 0 ? naira(order.balanceDue) : null,
      awaitingMeasurements: order.status === 'awaiting_measurements',
      dueDate: new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' }).format(order.dueDate),
      pickup: order.delivery?.method !== 'delivery',
      visit: payment.metadata?.draft?.visit ? `${APPOINTMENT_TYPE_LABELS[payment.metadata.draft.visit.type]}, ${formatWhen(new Date(payment.metadata.draft.visit.start))}` : null,
      url: `${env.CLIENT_URL}/account/orders/${order._id}`,
    });
  } catch (err) {
    logger.error({ err, order: order.orderNo }, 'Order confirmation email failed');
  }
}
