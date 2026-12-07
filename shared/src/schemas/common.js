import { z } from 'zod';
import { PAGINATION } from '../constants.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** Nigerian numbers are accepted as 080..., +23480... or 23480...; other countries need a +code. */
export const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .refine((v) => /^\+?\d{10,15}$/.test(v), 'Enter a valid phone number');

export const email = z.string({ required_error: 'Enter your email address' }).trim().toLowerCase().email('Enter a valid email address');

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).default(PAGINATION.DEFAULT_LIMIT),
  sort: z.string().trim().max(40).optional(),
  q: z.string().trim().max(100).optional(),
});
