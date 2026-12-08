import { ERROR_CODES } from '@northwear/shared/constants';
import { User } from '../models/index.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';
import { sendEmail } from '../services/email/mailer.js';
import { issueSession, revokeAllForUser, setRefreshCookie } from '../services/token.service.js';
import { sessionUser } from '../services/account/sessionUser.js';

export async function updateMe(req, res) {
  const user = await User.findById(req.user._id);
  const { name, phone, notificationPrefs } = req.body;
  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone || undefined;
  if (notificationPrefs) {
    for (const channel of Object.keys(notificationPrefs)) {
      Object.assign(user.notificationPrefs[channel], notificationPrefs[channel]);
    }
    user.markModified('notificationPrefs');
  }
  await user.save();
  return ok(res, { user: await sessionUser(user) });
}

/** Changes the password, signs out other devices, and keeps this one signed in. */
export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.comparePassword(req.body.currentPassword))) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, 'Your current password is not right.', {
      currentPassword: 'This does not match your current password.',
    });
  }
  await user.setPassword(req.body.newPassword);
  await user.save();
  await revokeAllForUser(user._id);
  await sendEmail(user.email, 'passwordChanged', { name: user.name });

  const fresh = await User.findById(user._id);
  const { accessToken, refreshToken } = await issueSession(fresh, { userAgent: req.get('user-agent'), ip: req.ip });
  setRefreshCookie(res, refreshToken);
  return ok(res, { user: await sessionUser(fresh), accessToken });
}
