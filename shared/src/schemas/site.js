/**
 * Phase 6: site content (journal, testimonials, FAQ, contact), admin settings,
 * try-on credit packs, search and analytics. Shared so the admin forms and the
 * API give the same messages.
 */
import { z } from 'zod';
import { CONTACT_TOPICS, CONTACT_STATUS, FAQ_TOPICS, HOME_SECTIONS, HOME_PHOTO_SLOTS, HOME_PHOTO_DECORATIVE, ANALYTICS_PERIODS } from '../constants.js';
import { objectId, phone, email, paginationQuery } from './common.js';
import { name } from './auth.js';

const text = (max, msg = `Keep it under ${max} characters`) => z.string().trim().max(max, msg);
const optionalText = (max) => text(max).optional().or(z.literal('').transform(() => undefined));
const optionalUrl = z.string().trim().url('Enter a full link, starting with https://').max(300).optional().or(z.literal('').transform(() => undefined));
/** Internal links ("/book") or full links. */
const linkTarget = z
  .string()
  .trim()
  .max(200)
  .refine((v) => /^\/[\w\-/?=&#.%]*$/.test(v) || /^https?:\/\//.test(v), 'Use a page on this site (/book) or a full link');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time, like 09:00');
const naira = (min, max) => z.coerce.number({ invalid_type_error: 'Enter an amount' }).int('Whole naira').min(min).max(max);

/* ───────────── Public ───────────── */

export const contactInput = z.object({
  name,
  email,
  phone: z.preprocess((v) => (v === '' || v == null ? undefined : v), phone.optional()),
  topic: z.enum(CONTACT_TOPICS.values, { errorMap: () => ({ message: 'Choose what it’s about' }) }),
  message: text(4000, 'Keep it under 4,000 characters').min(10, 'Tell us a little more so we can help'),
  // A field people never see: bots fill it in.
  website: z.string().max(200).optional(),
});

export const postListQuery = z.object({
  tag: optionalText(40),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(24).default(9),
});

/* ───────────── Admin: content ───────────── */

export const postInput = z.object({
  title: text(140).min(4, 'Give it a title'),
  excerpt: text(300).min(20, 'A sentence or two for the journal page and search results'),
  body: text(40_000, 'That’s very long: split it into two posts').min(80, 'Write a little more before publishing'),
  coverImage: text(400).min(1, 'Add a cover photo'),
  coverAlt: text(200).min(3, 'Describe the photo for people who can’t see it'),
  tags: z.array(text(40).min(1)).max(6).default([]),
  published: z.boolean().default(false),
});

export const testimonialInput = z.object({
  name: text(80).min(2, 'Who said it?'),
  context: optionalText(120),
  quote: text(600).min(10, 'Add their words'),
  rating: z.coerce.number().int().min(1).max(5).default(5),
  published: z.boolean().default(true),
});

export const faqInput = z.object({
  question: text(200).min(8, 'Write the question as a customer would ask it'),
  answer: text(2000).min(10, 'Answer it'),
  topic: z.enum(FAQ_TOPICS.values),
  published: z.boolean().default(true),
});

export const reorderInput = z.object({ ids: z.array(objectId).min(1).max(200) });

export const contactListQuery = paginationQuery.extend({ status: z.enum(CONTACT_STATUS.values).optional() });
export const contactUpdateInput = z.object({ status: z.enum(CONTACT_STATUS.values) });

/* ───────────── Admin: settings ───────────── */

const heroPanel = z.object({
  eyebrow: text(40).min(2, 'Add a short label'),
  title: text(70).min(4, 'Add a headline'),
  text: text(200).min(10, 'Add a line under the headline'),
  ctaLabel: text(30).min(2, 'Label the button'),
  ctaTo: linkTarget,
});

/** An uploaded photo: a secure link (Cloudinary, or any https image) or a file in our own media store. */
const photoUrl = z
  .string()
  .trim()
  .max(400)
  .regex(/^(https:\/\/[^\s"'()<>\\]+|\/api\/v1\/media\/[\w\-/.]+)$/, 'Upload the photo again');
const homePhoto = (slot) =>
  z.object({
    url: photoUrl,
    alt: HOME_PHOTO_DECORATIVE.includes(slot) ? text(200).default('') : text(200).min(3, 'Describe the photo for people who can’t see it'),
  });

/** One schema per setting key: the admin Settings page and the API share them. */
export const settingSchemas = {
  business: z.object({
    name: text(60).min(2),
    city: text(60).min(2),
    address: text(200).min(5, 'Add the street address'),
    phone: text(30).min(7, 'Add a phone number'),
    whatsapp: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s()+-]/g, ''))
      .refine((v) => /^\d{10,15}$/.test(v), 'The WhatsApp number with its country code, like 2348031234567'),
    email,
    mapQuery: optionalText(200),
    social: z
      .object({ instagram: optionalUrl, tiktok: optionalUrl, facebook: optionalUrl, x: optionalUrl })
      .default({}),
  }),
  hours: z
    .array(z.object({ day: z.number().int().min(0).max(6), open: time, close: time }).refine((h) => h.close > h.open, { message: 'Closing time is before opening', path: ['close'] }))
    .max(7)
    .refine((list) => new Set(list.map((h) => h.day)).size === list.length, 'Each day once'),
  'tryon.quota': z.object({
    guestPerDay: z.coerce.number().int().min(0).max(20),
    userPerDay: z.coerce.number().int().min(1).max(100),
  }),
  'tryon.retentionDays': z.coerce.number().int().min(1, 'At least a day').max(90, 'We keep photos for 90 days at most'),
  'tryon.credits': z.object({
    enabled: z.boolean(),
    packs: z
      .array(z.object({ id: z.string().trim().regex(/^[a-z0-9-]{1,20}$/), credits: z.coerce.number().int().min(1).max(500), price: naira(100, 1_000_000) }))
      .min(1, 'Add at least one pack')
      .max(4, 'Four packs at most'),
  }),
  'orders.depositPct': z.coerce.number().int().min(10, 'At least 10%').max(90, 'At most 90%'),
  'orders.delivery': z.object({
    homeState: text(40).min(2),
    local: naira(0, 100_000),
    nationwide: naira(0, 200_000),
    freeOver: naira(0, 10_000_000),
  }),
  academy: z.object({ directorName: text(80).min(3), directorTitle: text(80).min(3) }),
  home: z.object({
    announcement: z.object({
      enabled: z.boolean(),
      text: text(140),
      ctaLabel: optionalText(30),
      ctaTo: linkTarget.optional().or(z.literal('').transform(() => undefined)),
    }).refine((a) => !a.enabled || a.text.length >= 8, { message: 'Write the announcement, or switch it off', path: ['text'] }),
    hero: z.array(heroPanel).length(2),
    sections: z.object(Object.fromEntries(HOME_SECTIONS.values.map((k) => [k, z.boolean()]))),
  }),
  // Only the slots an admin replaced are stored; a missing (or null) slot means "the original photo".
  'home.photos': z.object(Object.fromEntries(HOME_PHOTO_SLOTS.values.map((k) => [k, homePhoto(k).nullish().transform((v) => v ?? undefined)]))),
};
export const SETTING_KEYS = Object.keys(settingSchemas);

export const emailTestInput = z.object({ to: email.optional() });

/* ───────────── Try-on credits ───────────── */

export const creditPurchaseInput = z.object({ pack: z.string().trim().regex(/^[a-z0-9-]{1,20}$/) });

/* ───────────── Admin desk ───────────── */

export const searchQuery = z.object({ q: z.string().trim().min(2, 'Type at least two letters').max(80) });
export const analyticsQuery = z.object({ period: z.enum(ANALYTICS_PERIODS.values).default('30d') });
