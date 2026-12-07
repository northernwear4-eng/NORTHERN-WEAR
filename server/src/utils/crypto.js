import crypto from 'node:crypto';

/** A URL-safe random token, e.g. for email verification links. */
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

/** One-way hash used to store tokens: a leaked database never exposes usable links. */
export const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

/**
 * Short-lived, resource-scoped tokens for EventSource streams (which can't send
 * an Authorization header). `scope` is e.g. "order:<id>".
 */
export function scopedToken(secret, scope, ttlSeconds) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto.createHmac('sha256', secret).update(`${scope}:${exp}`).digest('base64url');
  return `${exp}.${sig}`;
}
export function verifyScopedToken(secret, scope, token = '') {
  const [exp, sig] = String(token).split('.');
  if (!(Number(exp) > Date.now() / 1000) || !sig) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${scope}:${exp}`).digest('base64url');
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}
