import jwt from 'jsonwebtoken';
import { ERROR_CODES } from '@northwear/shared/constants';
import env from '../config/env.js';
import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

function readBearer(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

async function resolveUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'northwear' });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw AppError.unauthenticated('Your session has expired.', ERROR_CODES.TOKEN_EXPIRED);
    }
    throw AppError.unauthenticated('Your session is not valid. Please sign in again.', ERROR_CODES.INVALID_TOKEN);
  }
  // Fresh lookup so role changes and "sign out everywhere" apply immediately.
  const user = await User.findById(payload.sub).lean();
  if (!user || user.refreshTokenVersion !== payload.v) {
    throw AppError.unauthenticated('Your session has ended. Please sign in again.', ERROR_CODES.INVALID_TOKEN);
  }
  return user;
}

/** Requires a valid access token. Sets req.user (lean document). */
export const requireAuth = async (req, _res, next) => {
  try {
    const token = readBearer(req);
    if (!token) throw AppError.unauthenticated();
    req.user = await resolveUser(token);
    next();
  } catch (err) {
    next(err);
  }
};

/** Attaches req.user when a valid token is present, but never blocks guests. */
export const optionalAuth = async (req, _res, next) => {
  const token = readBearer(req);
  if (!token) return next();
  try {
    req.user = await resolveUser(token);
  } catch {
    /* treat as a guest */
  }
  next();
};

/** Allows the request if the user holds at least one of the given roles. */
export const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) return next(AppError.unauthenticated());
    if (!req.user.roles?.some((r) => roles.includes(r))) return next(AppError.forbidden());
    next();
  };
