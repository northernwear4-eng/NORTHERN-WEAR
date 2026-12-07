import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { ERROR_CODES } from '@northwear/shared/constants';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { RefreshToken, User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { randomToken, sha256 } from '../utils/crypto.js';

export const REFRESH_COOKIE = 'nw_rt';

/**
 * A rotated token presented again within this window is treated as a benign
 * race (two tabs refreshing at once), not theft. We issue a sibling token
 * instead of revoking the family.
 */
const REUSE_GRACE_MS = 10_000;

/** Short-lived access token. Contains no personal data, only the id, roles and token version. */
export function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), roles: user.roles, v: user.refreshTokenVersion ?? 0 }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
    issuer: 'northwear',
  });
}

async function createRefreshToken(userId, family, meta = {}) {
  const raw = randomToken(48);
  const doc = await RefreshToken.create({
    user: userId,
    tokenHash: sha256(raw),
    family,
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000),
    userAgent: meta.userAgent?.slice(0, 200),
    ip: meta.ip,
  });
  return { raw, doc };
}

/** Starts a new session (token family) after login or registration. */
export async function issueSession(user, meta) {
  const family = crypto.randomUUID();
  const { raw } = await createRefreshToken(user._id, family, meta);
  return { accessToken: signAccessToken(user), refreshToken: raw };
}

/**
 * Exchanges a refresh token for a new pair. Detects reuse: a token that was
 * already rotated (outside the grace window) revokes the entire family and
 * bumps the user's token version, signing out every device.
 */
export async function rotateSession(rawToken, meta) {
  const invalid = () => AppError.unauthenticated('Please sign in again.', ERROR_CODES.INVALID_TOKEN);
  if (!rawToken) throw invalid();

  const existing = await RefreshToken.findOne({ tokenHash: sha256(rawToken) });
  if (!existing) throw invalid();
  if (existing.expiresAt < new Date()) throw invalid();

  const user = await User.findById(existing.user);
  if (!user || user.disabledAt) throw invalid();

  if (existing.revokedAt) {
    const withinGrace = Date.now() - existing.revokedAt.getTime() < REUSE_GRACE_MS && existing.replacedByHash;
    if (!withinGrace) {
      logger.warn({ user: String(user._id), family: existing.family }, 'Refresh token reuse detected; revoking family');
      await RefreshToken.updateMany({ family: existing.family, revokedAt: null }, { revokedAt: new Date() });
      await User.updateOne({ _id: user._id }, { $inc: { refreshTokenVersion: 1 } });
      throw AppError.unauthenticated('For your security, please sign in again.', ERROR_CODES.TOKEN_REUSED);
    }
    const { raw } = await createRefreshToken(user._id, existing.family, meta);
    return { user, accessToken: signAccessToken(user), refreshToken: raw };
  }

  const { raw, doc } = await createRefreshToken(user._id, existing.family, meta);
  existing.revokedAt = new Date();
  existing.replacedByHash = doc.tokenHash;
  await existing.save();

  return { user, accessToken: signAccessToken(user), refreshToken: raw };
}

/** Ends the session this refresh token belongs to (single device). */
export async function revokeFamilyByToken(rawToken) {
  if (!rawToken) return;
  const existing = await RefreshToken.findOne({ tokenHash: sha256(rawToken) });
  if (existing) await RefreshToken.updateMany({ family: existing.family, revokedAt: null }, { revokedAt: new Date() });
}

/** Signs the user out on every device. */
export async function revokeAllForUser(userId) {
  await RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date() });
  await User.updateOne({ _id: userId }, { $inc: { refreshTokenVersion: 1 } });
}

export function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

export function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, refreshCookieOptions());
}

export function clearRefreshCookie(res) {
  const { maxAge: _maxAge, ...opts } = refreshCookieOptions();
  res.clearCookie(REFRESH_COOKIE, opts);
}
