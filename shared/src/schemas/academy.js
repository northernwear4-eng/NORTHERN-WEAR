/**
 * Academy: enrolment, the student workspace, grading, attendance and
 * certificates. Shared so the enrol form and the API agree on every message.
 */
import { z } from 'zod';
import {
  PROGRAMME_LEVELS,
  PROGRAMME_MODES,
  COHORT_STATUS,
  LESSON_TYPES,
  ENROLLMENT_STATUS,
  SUBMISSION_STATUS,
  CERTIFICATE_STATUS,
  ENROL_PAYMENT_PLANS,
  ACADEMY,
} from '../constants.js';
import { objectId, paginationQuery } from './common.js';
import { contactSchema } from './commerce.js';

const text = (max, msg = `Keep it under ${max} characters`) => z.string().trim().max(max, msg);
const optionalText = (max) => text(max).optional().or(z.literal('').transform(() => undefined));
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 09:30');
const uploadId = z.string().trim().regex(/^[a-z0-9_/-]{3,200}$/i, 'Not a valid upload');

/** Certificate numbers look like NWA-2026-0142. Lower case is accepted from people typing it. */
export const certNo = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,5}-\d{4}-\d{3,6}$/, 'Certificate numbers look like NWA-2026-0142');

/* ── Enrolment ── */
export const enrolDetailsSchema = contactSchema.extend({
  experience: z.enum(['none', 'some', 'professional'], { errorMap: () => ({ message: 'Tell us how much you’ve sewn before' }) }),
  goal: optionalText(300),
});

export const enrolInput = z.object({
  details: enrolDetailsSchema,
  paymentPlan: z.enum(ENROL_PAYMENT_PLANS.values, { errorMap: () => ({ message: 'Choose how you’d like to pay' }) }),
  /** What the student saw; a changed fee is caught before they pay. */
  expectedAmount: z.number().int().nonnegative().optional(),
});

/* ── Student workspace ── */
export const lessonProgressInput = z
  .object({
    completed: z.boolean().optional(),
    /** Video resume position in seconds. */
    position: z.number().min(0).max(60 * 60 * 6).optional(),
  })
  .refine((v) => v.completed !== undefined || v.position !== undefined, 'Nothing to save');

export const submissionInput = z.object({
  images: z
    .array(uploadId)
    .min(1, 'Add at least one photo of your work')
    .max(ACADEMY.MAX_SUBMISSION_IMAGES, `Up to ${ACADEMY.MAX_SUBMISSION_IMAGES} photos`),
  note: optionalText(1500),
});

/* ── Grading ── */
export const gradeInput = z.object({
  scores: z.array(z.object({ criterion: text(120), score: z.coerce.number().min(0) })).min(1),
  feedback: text(3000).min(2, 'Leave the student a line of feedback'),
  decision: z.enum(['graded', 'resubmit']),
});

export const submissionQuery = paginationQuery.extend({
  status: z.enum(SUBMISSION_STATUS.values).optional(),
  cohort: objectId.optional(),
});

/* ── Attendance ── */
export const attendanceQuery = z.object({ date: isoDay.optional() });
export const attendanceScanInput = z.object({ code: z.string().trim().min(10).max(200), date: isoDay });
export const attendanceSheetInput = z.object({
  date: isoDay,
  records: z.array(z.object({ enrollment: objectId, present: z.boolean() })).max(500),
});

/* ── Certificates ── */
export const certificateIssueInput = z.object({
  enrollment: objectId,
  grade: optionalText(40),
  reason: text(300).min(3, 'Say why you’re issuing this by hand'),
});
export const certificateRevokeInput = z.object({ reason: text(300).min(3, 'Give a reason; it shows on the verification page') });
export const certificateQuery = paginationQuery.extend({ status: z.enum(CERTIFICATE_STATUS.values).optional() });

/* ── Admin: programmes, cohorts, lessons, assignments, enrolments ── */
const image = z.object({ url: z.string().trim().min(1).max(500), alt: optionalText(200) });

export const programmeInput = z.object({
  title: text(120).min(3, 'Give the programme a title'),
  level: z.enum(PROGRAMME_LEVELS.values),
  durationWeeks: z.coerce.number().int().min(1, 'At least a week').max(104),
  mode: z.enum(PROGRAMME_MODES.values),
  fee: z.coerce.number().int('Whole naira only').min(0),
  instalmentPlan: z.object({ allowed: z.boolean(), parts: z.coerce.number().int().min(1).max(6) }),
  summary: text(400).min(10, 'Write a sentence or two'),
  description: optionalText(4000),
  outcomes: z.array(text(200)).max(12).default([]),
  curriculum: z
    .array(z.object({ week: z.coerce.number().int().min(1), title: text(120).min(1, 'Name this week'), topics: z.array(text(160)).max(10).default([]) }))
    .max(104)
    .default([]),
  kitIncluded: z.array(text(160)).max(20).default([]),
  coverImage: image.optional(),
  faqs: z.array(z.object({ q: text(200).min(3), a: text(1000).min(2) })).max(20).default([]),
  certificateRules: z.object({
    minAttendancePct: z.coerce.number().min(0).max(100),
    mustPassAllPracticals: z.boolean(),
    passMarkPct: z.coerce.number().min(0).max(100),
    finalProject: z.boolean(),
  }),
  published: z.boolean().default(true),
});

export const cohortInput = z
  .object({
    programme: objectId,
    name: text(120).min(3, 'Name the cohort, e.g. “March 2027 (Weekends)”'),
    startDate: isoDay,
    endDate: isoDay,
    schedule: z.array(z.object({ day: z.coerce.number().int().min(0).max(6), start: hhmm, end: hhmm })).min(1, 'Add at least one class day').max(7),
    location: optionalText(160),
    capacity: z.coerce.number().int().min(1, 'At least one seat').max(500),
    tutors: z.array(objectId).max(10).default([]),
    status: z.enum(COHORT_STATUS.values).optional(),
  })
  .refine((c) => c.endDate >= c.startDate, { path: ['endDate'], message: 'Ends before it starts' })
  .refine((c) => c.schedule.every((s) => s.end > s.start), { path: ['schedule'], message: 'Each class must end after it starts' });

export const lessonInput = z.object({
  week: z.coerce.number().int().min(1),
  order: z.coerce.number().int().min(0).default(0),
  title: text(160).min(2, 'Give the lesson a title'),
  type: z.enum(LESSON_TYPES.values),
  durationMin: z.coerce.number().int().min(0).max(600).optional(),
  content: optionalText(20000),
  videoUrl: z.string().trim().url('Paste a full video link').max(500).optional().or(z.literal('').transform(() => undefined)),
  attachments: z.array(z.object({ name: text(120).min(1), url: z.string().trim().url().max(500) })).max(10).default([]),
});

export const assignmentInput = z.object({
  week: z.coerce.number().int().min(1),
  title: text(160).min(2, 'Give the assignment a title'),
  brief: text(4000).min(5, 'Tell students what to make'),
  rubric: z.array(z.object({ criterion: text(120).min(1), maxScore: z.coerce.number().int().min(1).max(100) })).min(1, 'Add at least one marking criterion').max(12),
  dueOffsetDays: z.coerce.number().int().min(0).max(120),
  isPractical: z.boolean(),
  isFinalProject: z.boolean(),
});

export const enrollmentQuery = paginationQuery.extend({
  cohort: objectId.optional(),
  programme: objectId.optional(),
  status: z.enum(ENROLLMENT_STATUS.values).optional(),
  overdue: z.coerce.boolean().optional(),
});
export const enrollmentUpdateInput = z.object({ status: z.enum(['active', 'withdrawn', 'completed']) });
export const cohortQuery = paginationQuery.extend({ programme: objectId.optional(), status: z.enum(COHORT_STATUS.values).optional() });
