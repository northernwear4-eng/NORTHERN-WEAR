import { z } from 'zod';
import { ROLES } from '../constants.js';
import { phone } from './common.js';
import { name } from './auth.js';

export const updateProfileSchema = z.object({
  name: name.optional(),
  phone: phone.optional().or(z.literal('').transform(() => null)),
  notificationPrefs: z
    .object({
      email: z.object({ orders: z.boolean(), academy: z.boolean(), marketing: z.boolean() }).partial().optional(),
      sms: z.object({ orders: z.boolean(), reminders: z.boolean() }).partial().optional(),
      whatsapp: z.object({ orders: z.boolean() }).partial().optional(),
    })
    .optional(),
});

export const updateRolesSchema = z.object({
  roles: z.array(z.enum(ROLES.values)).min(1, 'A user needs at least one role'),
});

export const newsletterSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  source: z.string().trim().max(40).optional(),
});
