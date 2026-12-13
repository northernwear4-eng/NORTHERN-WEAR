import { z } from 'zod';
import {
  MEASUREMENT_FIELDS,
  MEASUREMENT_UNITS,
  GENDERS,
  PAYMENT_PLAN,
  PAYMENT_STATUS,
  PAYMENT_PURPOSE,
  DELIVERY_METHODS,
  OWN_FABRIC_HANDOVER,
  APPOINTMENT_TYPES,
  CUSTOMER_APPOINTMENT_TYPES,
  APPOINTMENT_STATUS,
  ORDER_STATUS,
  NIGERIAN_STATES,
  STYLE_CATEGORIES,
} from '../constants.js';
import { rangeError } from '../measurements.js';
import { objectId, phone, email, paginationQuery } from './common.js';
import { name } from './auth.js';
import { imageInput } from './catalogue.js';

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .optional()
    .or(z.literal('').transform(() => undefined));

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
/** A storage id from our own signed upload (the server checks the folder and builds the URL). */
const uploadId = z.string().trim().regex(/^[a-z0-9_/-]{3,200}$/i, 'Not a valid upload');

/* ─────────────────────── Measurements ─────────────────────── */
const measureValue = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
  z.number({ invalid_type_error: 'Enter a number' }).positive('Enter a number above 0').max(400, 'That number is too large').optional()
);

export const measurementValuesSchema = z.object(Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f, measureValue])));

const profileBase = z.object({
  label: z.string({ required_error: 'Give this profile a name' }).trim().min(1, 'Give this profile a name').max(40, 'Keep it under 40 characters'),
  unit: z.enum(MEASUREMENT_UNITS.values).default('cm'),
  gender: z.enum(GENDERS.values).default('men'),
  values: measurementValuesSchema.default({}),
  notes: optionalText(1000),
  isDefault: z.boolean().optional(),
});

/** Range-checks every value in the profile's own unit. */
const checkRanges = (p, ctx) => {
  let filled = 0;
  for (const f of MEASUREMENT_FIELDS) {
    const v = p.values?.[f];
    if (v === undefined) continue;
    filled += 1;
    const err = rangeError(f, v, p.unit);
    if (err) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['values', f], message: err });
  }
  if (!filled) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['values'], message: 'Add at least one measurement' });
};

export const measurementProfileInput = profileBase.superRefine(checkRanges);

/* ─────────────────────── Configurator ─────────────────────── */
const selectionsSchema = z
  .record(z.union([z.string().max(40), z.array(z.string().max(40)).max(12)]))
  .refine((r) => Object.keys(r).length <= 30, 'Too many options')
  .default({});

export const monogramSchema = z
  .string()
  .trim()
  .max(12, 'Up to 12 characters')
  .regex(/^[\p{L}\p{N} .&'-]*$/u, 'Letters, numbers and simple punctuation only')
  .optional()
  .or(z.literal('').transform(() => undefined));

export const savedDesignInput = z.object({
  style: objectId,
  fabric: objectId.optional(),
  selections: selectionsSchema,
  monogram: monogramSchema,
  name: optionalText(60),
});

export const draftInput = z.object({
  data: z.record(z.any()).refine((d) => JSON.stringify(d).length <= 50_000, 'Draft is too large'),
});
export const draftKey = z.string().regex(/^[a-z0-9:_-]{2,80}$/i, 'Invalid draft key');

/* ─────────────────────────── Cart ─────────────────────────── */
/** The customer's own fabric, in place of one of ours: what it is, how much, and how it gets to us. */
export const ownFabricInput = z.object({
  description: z
    .string({ required_error: 'Tell us about your fabric' })
    .trim()
    .min(3, 'Tell us about your fabric, e.g. navy Swiss voile')
    .max(300, 'Keep it under 300 characters'),
  yards: z.coerce.number().min(0.5, 'At least half a yard').max(40, 'Up to 40 yards').optional(),
  handover: z.enum(OWN_FABRIC_HANDOVER.values, { errorMap: () => ({ message: 'Choose how it reaches us' }) }),
});

export const cartItemInput = z.object({
  style: objectId,
  fabric: objectId.optional(),
  ownFabric: ownFabricInput.optional(),
  selections: selectionsSchema,
  monogram: monogramSchema,
  measurementProfile: objectId.nullish(),
  qty: z.coerce.number().int().min(1, 'At least 1').max(20, 'Up to 20 at a time').default(1),
});

export const cartItemUpdate = z
  .object({
    // Market lines go up to PRODUCT_MAX_QTY; the server holds tailored lines to 20.
    qty: z.coerce.number().int().min(1).max(100).optional(),
    measurementProfile: objectId.nullable().optional(),
    fabric: objectId.optional(),
    // null switches the line back to one of our fabrics.
    ownFabric: ownFabricInput.nullable().optional(),
    selections: selectionsSchema.optional(),
    monogram: monogramSchema,
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

/* ───────────────────────── Checkout ───────────────────────── */
export const addressSchema = z.object({
  line1: z.string({ required_error: 'Enter your street address' }).trim().min(4, 'Enter your street address').max(160),
  city: z.string({ required_error: 'Enter your town or city' }).trim().min(2, 'Enter your town or city').max(60),
  state: z.enum(NIGERIAN_STATES, { errorMap: () => ({ message: 'Choose your state' }) }),
  notes: optionalText(200),
});

export const deliverySchema = z
  .object({
    method: z.enum(DELIVERY_METHODS.values, { errorMap: () => ({ message: 'Choose pickup or delivery' }) }),
    address: addressSchema.optional(),
  })
  .superRefine((d, ctx) => {
    if (d.method === 'delivery' && !d.address) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['address', 'line1'], message: 'Enter your delivery address' });
  });

export const contactSchema = z.object({
  name,
  email,
  phone: z.string({ required_error: 'Enter a phone number we can call' }).pipe(phone),
});

export const MEASUREMENT_MODES = ['profile', 'later', 'visit'];

export const checkoutInput = z
  .object({
    contact: contactSchema,
    delivery: deliverySchema,
    /** One per made-to-measure line; market products need none (a market-only bag sends an empty list). */
    measurements: z.array(z.object({ itemId: objectId, mode: z.enum(MEASUREMENT_MODES), profile: objectId.optional() })).default([]),
    visit: z.object({ start: z.coerce.date(), type: z.enum(['measurement', 'home_visit']) }).optional(),
    paymentPlan: z.enum(PAYMENT_PLAN.values).default('full'),
    notes: optionalText(500),
    /** The total the customer saw. If the server's differs, we stop and show the new price. */
    expectedTotal: z.coerce.number().min(0).optional(),
  })
  .superRefine((c, ctx) => {
    c.measurements.forEach((m, i) => {
      if (m.mode === 'profile' && !m.profile)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['measurements', i, 'profile'], message: 'Choose a measurement profile' });
    });
    if (c.measurements.some((m) => m.mode === 'visit') && !c.visit)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['visit', 'start'], message: 'Pick a time for your measurement visit' });
    if (c.visit?.type === 'home_visit' && c.delivery.method !== 'delivery')
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['visit', 'type'], message: 'Home visits need your address: choose delivery, or come to the workshop' });
  });

/* ─────────────────────── Appointments ─────────────────────── */
export const slotsQuery = z.object({
  type: z.enum(CUSTOMER_APPOINTMENT_TYPES.values).default('consultation'),
  from: isoDay.optional(),
  days: z.coerce.number().int().min(1).max(42).default(14),
});

export const appointmentInput = z
  .object({
    type: z.enum(CUSTOMER_APPOINTMENT_TYPES.values, { errorMap: () => ({ message: 'Choose what the visit is for' }) }),
    start: z.coerce.date({ errorMap: () => ({ message: 'Pick a time' }) }),
    notes: optionalText(500),
    guest: z.object({ name, phone: z.string({ required_error: 'Enter a phone number' }).pipe(phone), email: email.optional().or(z.literal('').transform(() => undefined)) }).optional(),
    address: addressSchema.optional(),
    order: objectId.optional(),
  })
  .superRefine((a, ctx) => {
    if (a.type === 'home_visit' && !a.address) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['address', 'line1'], message: 'Enter the address we should visit' });
  });

export const appointmentListQuery = z.object({
  from: isoDay.optional(),
  to: isoDay.optional(),
  staff: objectId.optional(),
  status: z.enum(APPOINTMENT_STATUS.values).optional(),
  type: z.enum(APPOINTMENT_TYPES.values).optional(),
});

export const appointmentUpdate = z
  .object({
    status: z.enum(APPOINTMENT_STATUS.values).optional(),
    staff: objectId.nullable().optional(),
    start: z.coerce.date().optional(),
    notes: optionalText(500),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

/* ────────────────────────── Orders ────────────────────────── */
export const attachMeasurementsInput = z.object({ items: z.array(objectId).min(1, 'Choose at least one item'), profile: objectId });

export const orderStatusInput = z.object({
  status: z.enum(ORDER_STATUS.values),
  note: optionalText(500),
  photos: z.array(uploadId).max(6, 'Up to 6 photos').default([]),
  notify: z.boolean().default(true),
});

export const orderBulkStatusInput = z.object({
  ids: z.array(objectId).min(1).max(100),
  status: z.enum(ORDER_STATUS.values),
  note: optionalText(500),
});

export const orderUpdateInput = z
  .object({
    assignedStaff: z.array(objectId).max(5).optional(),
    dueDate: z.coerce.date().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export const orderNoteInput = z.object({ text: z.string().trim().min(1, 'Write a note').max(1000) });

export const recordMeasurementsInput = profileBase
  .extend({ label: profileBase.shape.label.default('Taken at the workshop'), items: z.array(objectId).min(1) })
  .superRefine(checkRanges);

export const adminOrderQuery = paginationQuery.extend({
  status: z.enum([...ORDER_STATUS.values, 'active']).optional(),
  plan: z.enum(PAYMENT_PLAN.values).optional(),
  staff: objectId.optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
  balance: z.enum(['due', 'clear']).optional(),
  format: z.enum(['json', 'csv']).default('json'),
});

export const adminPaymentQuery = paginationQuery.extend({
  status: z.enum(PAYMENT_STATUS.values).optional(),
  purpose: z.enum(PAYMENT_PURPOSE.values).optional(),
  from: isoDay.optional(),
  to: isoDay.optional(),
  format: z.enum(['json', 'csv']).default('json'),
});

/* ────────────────────────── Reviews ───────────────────────── */
export const reviewInput = z.object({
  order: objectId,
  style: objectId.optional(),
  rating: z.coerce.number().int().min(1, 'Choose a rating').max(5),
  text: optionalText(2000),
  images: z.array(uploadId).max(4, 'Up to 4 photos').default([]),
});

export const reviewModerateInput = z.object({ approved: z.boolean() });
export const adminReviewQuery = paginationQuery.extend({ approved: z.enum(['true', 'false', 'all']).default('false') });

/* ─────────────────────── Misc inputs ──────────────────────── */
export const manualPaymentInput = z.object({
  amount: z.coerce.number({ invalid_type_error: 'Enter an amount' }).int('Whole naira only').positive('Enter an amount'),
  method: z.enum(['cash', 'transfer', 'pos'], { errorMap: () => ({ message: 'How was it paid?' }) }),
  note: optionalText(200),
});
export const wishlistMergeInput = z.object({ styles: z.array(objectId).max(100) });
export const customerOrdersQuery = paginationQuery.extend({ status: z.enum(['active', 'past']).optional() });
export const mockPaymentInput = z.object({ outcome: z.enum(['success', 'failed']).default('success') });

/* ── Your own style ── */
/** A customer asking us to sew their own design in one of our fabrics. */
export const styleRequestInput = z.object({
  fabric: objectId,
  category: z.enum(STYLE_CATEGORIES.values, { errorMap: () => ({ message: 'Choose the kind of garment' }) }),
  gender: z.enum(['men', 'women', 'boys', 'girls'], { errorMap: () => ({ message: 'Choose who it’s for' }) }),
  description: z.string().trim().min(10, 'Tell us a little about the style: a sentence or two is enough').max(1500, 'Keep it under 1,500 characters'),
  photos: z.array(imageInput).max(4, 'Up to 4 photos').default([]),
});

/** The workshop's price for a request. */
export const styleQuoteInput = z.object({
  price: z.coerce.number().int('Whole naira only').min(1000, 'Enter the full price, at least ₦1,000').max(10_000_000),
  turnaroundDays: z.coerce.number().int().min(1, 'At least a day').max(180, 'Up to 180 days'),
  message: z.string().trim().max(1000).optional(),
});

/** Turning a request down, with the reason the customer will read. */
export const styleDeclineInput = z.object({
  message: z.string().trim().min(5, 'Tell the customer why, in a sentence').max(1000),
});
