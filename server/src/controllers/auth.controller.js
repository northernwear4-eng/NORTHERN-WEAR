import env from '../config/env.js';
import { ERROR_CODES } from '@northwear/shared/constants';
import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok, created } from '../utils/respond.js';
import { randomToken, sha256 } from '../utils/crypto.js';
import { sendEmail } from '../services/email/mailer.js';
import { claimGuestData } from '../services/guestClaim.js';
import { sessionUser } from '../services/account/sessionUser.js';
import {
  REFRESH_COOKIE,
  issueSession,
  rotateSession,
  revokeFamilyByToken,
  revokeAllForUser,
  setRefreshCookie,
  clearRefreshCookie,
} from '../services/token.service.js';

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const meta = (req) => ({ userAgent: req.get('user-agent'), ip: req.ip });

/** Creates a fresh verification token, stores its hash and emails the link. */
async function sendVerification(user) {
  const token = randomToken();
  user.emailVerifyTokenHash = sha256(token);
  user.emailVerifyExpires = new Date(Date.now() + DAY);
  await user.save();
  await sendEmail(user.email, 'verifyEmail', { name: user.name, url: `${env.CLIENT_URL}/verify-email/${token}` });
}

async function startSession(res, req, user, status = 200) {
  const { accessToken, refreshToken } = await issueSession(user, meta(req));
  // Try-ons and cart items made before signing in come along with the customer.
  if (req.guestId) await claimGuestData(user, req.guestId);
  setRefreshCookie(res, refreshToken);
  const payload = { user: await sessionUser(user), accessToken };
  return status === 201 ? created(res, payload) : ok(res, payload);
}

export async function register(req, res) {
  const { name, email, phone, password } = req.body;
  if (await User.exists({ email })) {
    throw AppError.conflict('An account with this email already exists. Try signing in instead.', {
      email: 'An account with this email already exists.',
    });
  }
  const user = new User({ name, email, phone, roles: ['customer'] });
  await user.setPassword(password);
  await user.save();
  await sendVerification(user);
  return startSession(res, req, user, 201);
}

export async function login(req, res) {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  // Same message whether the email or the password is wrong: no account enumeration.
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, 'That email and password combination did not work.');
  }
  if (user.disabledAt) throw AppError.forbidden('This account has been disabled. Please contact us.');
  user.lastLoginAt = new Date();
  await user.save();
  return startSession(res, req, user);
}

export async function refresh(req, res) {
  try {
    const { user, accessToken, refreshToken } = await rotateSession(req.cookies?.[REFRESH_COOKIE], meta(req));
    setRefreshCookie(res, refreshToken);
    return ok(res, { user: await sessionUser(user), accessToken });
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
}

export async function logout(req, res) {
  await revokeFamilyByToken(req.cookies?.[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  return ok(res, { loggedOut: true });
}

export async function logoutAll(req, res) {
  await revokeAllForUser(req.user._id);
  clearRefreshCookie(res);
  return ok(res, { loggedOut: true });
}

export async function me(req, res) {
  return ok(res, { user: await sessionUser(req.user) });
}

export async function verifyEmail(req, res) {
  const user = await User.findOne({
    emailVerifyTokenHash: sha256(req.body.token),
    emailVerifyExpires: { $gt: new Date() },
  }).select('+emailVerifyTokenHash +emailVerifyExpires');
  if (!user) {
    throw new AppError(400, ERROR_CODES.INVALID_TOKEN, 'This confirmation link has expired or was already used.');
  }
  user.emailVerified = true;
  user.emailVerifyTokenHash = undefined;
  user.emailVerifyExpires = undefined;
  await user.save();
  return ok(res, { user: await sessionUser(user) });
}

export async function resendVerification(req, res) {
  const user = await User.findById(req.user._id);
  if (user.emailVerified) return ok(res, { alreadyVerified: true });
  await sendVerification(user);
  return ok(res, { sent: true });
}

export async function forgotPassword(req, res) {
  const user = await User.findOne({ email: req.body.email });
  if (user && !user.disabledAt) {
    const token = randomToken();
    user.passwordResetTokenHash = sha256(token);
    user.passwordResetExpires = new Date(Date.now() + HOUR);
    await user.save();
    await sendEmail(user.email, 'passwordReset', { name: user.name, url: `${env.CLIENT_URL}/reset-password/${token}` });
  }
  // Always the same answer, so the form can't be used to discover accounts.
  return ok(res, { sent: true });
}

export async function resetPassword(req, res) {
  const user = await User.findOne({
    passwordResetTokenHash: sha256(req.body.token),
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpires');
  if (!user) throw new AppError(400, ERROR_CODES.INVALID_TOKEN, 'This reset link has expired. Please request a new one.');

  await user.setPassword(req.body.password);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  user.emailVerified = true; // they proved they own the inbox
  await user.save();
  await revokeAllForUser(user._id);
  await sendEmail(user.email, 'passwordChanged', { name: user.name });

  const fresh = await User.findById(user._id);
  return startSession(res, req, fresh);
}
