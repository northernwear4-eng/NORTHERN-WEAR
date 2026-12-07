import rateLimit from 'express-rate-limit';
import { ERROR_CODES } from '@northwear/shared/constants';
import env from '../config/env.js';

const handler = (_req, res, _next, options) =>
  res.status(options.statusCode).json({
    success: false,
    error: { code: ERROR_CODES.RATE_LIMITED, message: options.message },
  });

const make = (windowMs, limit, message) =>
  rateLimit({
    windowMs,
    limit: env.isTest ? 10_000 : limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message,
    handler,
  });

/** General API ceiling per IP. */
export const apiLimiter = make(15 * 60 * 1000, 600, 'Too many requests. Please slow down a little.');

/** Sign-in, sign-up and password reset: tight to slow down credential stuffing. */
export const authLimiter = make(15 * 60 * 1000, 20, 'Too many attempts. Please wait a few minutes and try again.');

/** Public endpoints that could be scraped (certificate verification, newsletter). */
export const publicFormLimiter = make(60 * 60 * 1000, 30, 'Too many requests from this device. Try again later.');

/** Try-on jobs cost real money per render: a separate, tighter ceiling. */
export const tryOnLimiter = make(10 * 60 * 1000, 20, 'You are trying on very quickly. Please wait a few minutes.');

/** Upload links and file uploads. */
export const uploadLimiter = make(10 * 60 * 1000, 40, 'Too many uploads. Please wait a few minutes.');

/** Public certificate checks: generous for a person, tight for a scraper walking certificate numbers. */
export const verifyLimiter = make(15 * 60 * 1000, 60, 'Too many certificate checks from this device. Try again in a few minutes.');
