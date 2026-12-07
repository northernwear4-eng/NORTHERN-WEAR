/**
 * Careers: job listings, the three-step application and the admin ATS.
 * Shared so the apply form and the API give the same messages.
 */
import { z } from 'zod';
import { JOB_TYPES, APPLICATION_STATUS, CAREERS } from '../constants.js';
import { objectId, paginationQuery } from './common.js';
import { contactSchema } from './commerce.js';
import { certNo } from './academy.js';

const text = (max, msg = `Keep it under ${max} characters`) => z.string().trim().max(max, msg);
const optionalText = (max) => text(max).optional().or(z.literal('').transform(() => undefined));
const uploadId = z.string().trim().regex(/^[a-z0-9_/-]{3,200}$/i, 'Not a valid upload');
const list = (max, each = 160) => z.array(text(each).min(1)).max(max).default([]);

/* ── Public ── */
export const jobQuery = z.object({
  q: optionalText(80),
  department: optionalText(60),
  type: z.enum(JOB_TYPES.values).optional(),
  location: optionalText(60),
});

/** Step 1: who you are and what you've done. */
export const applicantDetailsSchema = contactSchema.extend({
  location: text(80).min(2, 'Which town or city are you in?'),
  yearsExperience: z.coerce
    .number({ invalid_type_error: 'Enter a number of years' })
    .int('Whole years')
    .min(0, 'Enter 0 if you’re just starting')
    .max(60, 'That’s a long career! Check the number'),
  coverNote: text(3000, 'Keep it under 3,000 characters').min(30, 'Tell us a little more: a few sentences is plenty'),
});

/** Step 2: the work itself. */
export const portfolioSchema = z.object({
  portfolio: z
    .array(z.object({ publicId: uploadId, caption: optionalText(140) }))
    .min(CAREERS.MIN_PORTFOLIO, `Add at least ${CAREERS.MIN_PORTFOLIO} photos of your work`)
    .max(CAREERS.MAX_PORTFOLIO, `Up to ${CAREERS.MAX_PORTFOLIO} photos`),
  cv: uploadId.optional(),
  cvName: optionalText(120),
  skills: z.array(text(60).min(1)).min(1, 'Tick at least one skill').max(30),
  certNo: certNo.optional().or(z.literal('').transform(() => undefined)),
});

export const applicationInput = z.object({
  /** A job slug, or "talent-pool" to be considered for future roles. */
  job: z.string().trim().min(1).max(120),
  details: applicantDetailsSchema,
  ...portfolioSchema.shape,
});

export const certificateCheckInput = z.object({ certNo, name: optionalText(120) });

/* ── Admin ── */
export const jobInput = z.object({
  title: text(120).min(3, 'Give the role a title'),
  department: text(60).min(2, 'Which team is it in?'),
  type: z.enum(JOB_TYPES.values),
  location: text(80).min(2, 'Where is the role based?'),
  summary: text(300).min(10, 'One or two sentences for the listing'),
  description: optionalText(5000),
  responsibilities: list(15, 200),
  requirements: list(15, 200),
  skills: list(20, 60),
  salaryRange: optionalText(80),
  open: z.boolean().default(true),
  closesAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
    .optional()
    .or(z.literal('').transform(() => undefined))
    .nullable(),
});

export const applicationQuery = paginationQuery.extend({
  job: z.union([objectId, z.literal('talent-pool')]).optional(),
  status: z.enum(APPLICATION_STATUS.values).optional(),
  /** Query strings are text, so "false" must not coerce to true. */
  verified: z.preprocess((v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : undefined), z.boolean().optional()),
});

export const applicationMoveInput = z.object({
  status: z.enum(APPLICATION_STATUS.values),
  /** Send the stage email (the template can be edited in the ATS). */
  notify: z.boolean().default(true),
});

export const applicationUpdateInput = z
  .object({
    rating: z.number().int().min(0).max(5).optional(),
    note: optionalText(2000),
  })
  .refine((v) => v.rating !== undefined || v.note, 'Nothing to save');

export const interviewInput = z.object({
  type: z.enum(['interview', 'practical_test']),
  start: z.coerce.date({ errorMap: () => ({ message: 'Pick a time' }) }),
  notes: optionalText(500),
});

export const hireInput = z.object({
  title: text(80).min(2, 'What will their job title be?'),
  skills: z.array(text(60)).max(30).default([]),
});

const template = z.object({ subject: text(160).min(3, 'Add a subject'), body: text(4000).min(10, 'Write the message') });
export const stageEmailsInput = z.object(
  Object.fromEntries(['shortlisted', 'practical_test', 'interview', 'offer', 'hired', 'rejected'].map((k) => [k, template]))
);

export const staffUpdateInput = z.object({
  title: text(80).min(2, 'Add a job title'),
  skills: z.array(text(60)).max(30).default([]),
  bio: optionalText(600),
  active: z.boolean(),
  availability: z
    .array(
      z
        .object({ day: z.coerce.number().int().min(0).max(6), start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) })
        .refine((a) => a.end > a.start, { message: 'Ends before it starts', path: ['end'] })
    )
    .max(14)
    .default([]),
});
