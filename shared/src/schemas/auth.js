import { z } from 'zod';
import { email, phone } from './common.js';

export const password = z
  .string({ required_error: 'Choose a password' })
  .min(8, 'Use at least 8 characters')
  .max(128, 'That is a little too long')
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Mix letters and at least one number');

export const name = z.string({ required_error: 'Tell us your name' }).trim().min(2, 'Tell us your name').max(80, 'Keep it under 80 characters');

export const registerSchema = z.object({
  name,
  email,
  phone: phone.optional().or(z.literal('').transform(() => undefined)),
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'This link is not valid'),
  password,
});

export const verifyEmailSchema = z.object({ token: z.string().min(20, 'This link is not valid') });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: password,
});
