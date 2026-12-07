/**
 * Payment providers behind one interface:
 *
 *   initialize({ ref, amount, email, metadata, callbackUrl }) → { accessCode, authorizationUrl }
 *   verifySignature(rawBody, headers) → boolean
 *   parseEvent(rawBody) → { type, ref, amount, currency, paidAt, raw }
 *   verify(ref) → { status, amount, currency, paidAt, raw } | null   (server-to-server check)
 *
 * Amounts are in naira everywhere in our code; providers convert to kobo.
 * A payment is only ever marked paid by a webhook whose signature checks out.
 */
import crypto from 'node:crypto';
import env from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

const hmac = (secret, raw) => crypto.createHmac('sha512', secret).update(raw).digest('hex');

function safeEqualHex(a = '', b = '') {
  const x = Buffer.from(String(a), 'hex');
  const y = Buffer.from(String(b), 'hex');
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Paystack-shaped event body → our normalised event. */
function parsePaystackEvent(raw) {
  const body = JSON.parse(Buffer.isBuffer(raw) ? raw.toString('utf8') : raw);
  const d = body.data || {};
  return {
    type: body.event,
    ref: d.reference,
    amount: Number(d.amount) / 100,
    currency: d.currency || 'NGN',
    paidAt: d.paid_at ? new Date(d.paid_at) : new Date(),
    raw: { id: d.id, status: d.status, channel: d.channel, gateway_response: d.gateway_response, customer: d.customer?.email, paid_at: d.paid_at },
  };
}

export class PaymentUnavailable extends AppError {
  constructor(message = 'We could not reach the payment service. Please try again in a moment.') {
    super(502, 'PAYMENT_UNAVAILABLE', message);
  }
}

/* ───────────────────────── Paystack ───────────────────────── */
const PAYSTACK = 'https://api.paystack.co';

async function paystackFetch(path, init = {}) {
  let res;
  try {
    res = await fetch(`${PAYSTACK}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PaymentUnavailable();
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status === false) {
    const err = new PaymentUnavailable(res.status >= 500 ? undefined : 'The payment could not be started. Please try again.');
    err.detail = body.message;
    throw err;
  }
  return body.data;
}

export const paystack = {
  name: 'paystack',
  get publicKey() {
    return env.PAYSTACK_PUBLIC_KEY;
  },
  async initialize({ ref, amount, email, metadata, callbackUrl }) {
    const data = await paystackFetch('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({ reference: ref, amount: Math.round(amount * 100), email, currency: 'NGN', metadata, callback_url: callbackUrl }),
    });
    return { accessCode: data.access_code, authorizationUrl: data.authorization_url };
  },
  verifySignature(raw, headers) {
    return safeEqualHex(headers['x-paystack-signature'], hmac(env.PAYSTACK_SECRET_KEY, raw));
  },
  parseEvent: parsePaystackEvent,
  async verify(ref) {
    const d = await paystackFetch(`/transaction/verify/${encodeURIComponent(ref)}`);
    return { status: d.status, amount: Number(d.amount) / 100, currency: d.currency, paidAt: d.paid_at ? new Date(d.paid_at) : null, raw: { id: d.id, status: d.status, channel: d.channel } };
  },
};

/* ─────────────────────────── Mock ─────────────────────────── */
// For development without Paystack keys. The "Pay" button in the mock sheet
// builds a Paystack-shaped event, signs it with a server-only secret and sends
// it through exactly the same webhook handler, signature check included.
export const mock = {
  name: 'mock',
  publicKey: null,
  async initialize({ ref }) {
    return { accessCode: `mock_${ref}`, authorizationUrl: null };
  },
  verifySignature(raw, headers) {
    return safeEqualHex(headers['x-paystack-signature'], hmac(env.PAYMENT_MOCK_SECRET, raw));
  },
  parseEvent: parsePaystackEvent,
  async verify() {
    return null;
  },
  /** Builds a signed charge.success event, as Paystack would send it. */
  signedEvent(payment) {
    const raw = Buffer.from(
      JSON.stringify({
        event: 'charge.success',
        data: {
          id: Date.now(),
          reference: payment.ref,
          amount: Math.round(payment.amount * 100),
          currency: payment.currency || 'NGN',
          status: 'success',
          channel: 'card',
          gateway_response: 'Approved (test)',
          paid_at: new Date().toISOString(),
          customer: { email: payment.metadata?.email },
        },
      })
    );
    return { raw, headers: { 'x-paystack-signature': hmac(env.PAYMENT_MOCK_SECRET, raw) } };
  },
};

const providers = { paystack, mock };
export const activeProvider = () => providers[env.paymentProvider];
export const providerByName = (name) => providers[name];
