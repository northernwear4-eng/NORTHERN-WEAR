import crypto from 'node:crypto';
import env from '../config/env.js';

export const GUEST_COOKIE = 'nw_gid';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reads the anonymous guest id (used for guest try-ons and carts): the cookie, or else the
 * X-Guest-Id header the web app sends. The header matters when the site and the API are on
 * different hosts, where many browsers refuse the cookie as a third-party one; without it a
 * guest's bag would be lost the moment they sign up.
 */
export const readGuest = (req, _res, next) => {
  const id = req.cookies?.[GUEST_COOKIE] || req.get('x-guest-id');
  if (id && UUID.test(id)) req.guestId = id;
  next();
};

/** Ensures a guest id exists, creating the cookie on first use. */
export const ensureGuest = (req, res, next) => {
  if (!req.guestId) {
    req.guestId = crypto.randomUUID();
    res.cookie(GUEST_COOKIE, req.guestId, {
      httpOnly: true,
      sameSite: env.COOKIE_SAMESITE,
      secure: env.COOKIE_SECURE,
      path: '/',
      maxAge: 365 * 24 * 60 * 60 * 1000,
    });
  }
  next();
};

/** Who owns what this request creates: the signed-in user, or the guest. */
export function ownerOf(req) {
  if (req.user) return { type: 'user', id: String(req.user._id), key: `u_${req.user._id}`, filter: { user: req.user._id } };
  if (req.guestId) return { type: 'guest', id: req.guestId, key: `g_${req.guestId}`, filter: { user: null, guestId: req.guestId } };
  return null;
}
