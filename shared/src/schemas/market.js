/**
 * The Market: ready-made clothes, cloth by the yard (shadda, lace, atampa),
 * caps and accessories. Admin and staff list products; customers buy them
 * through the same bag and checkout as made-to-measure garments.
 */
import { z } from 'zod';
import { PRODUCT_UNITS, PRODUCT_SORTS, PRODUCT_MAX_QTY } from '../constants.js';
import { objectId } from './common.js';
import { imageInput } from './catalogue.js';

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers and dashes only');
const optionalSlug = slug.optional().or(z.literal('').transform(() => undefined));
const money = z.coerce.number({ invalid_type_error: 'Enter a price' }).int('Whole naira only').min(0, 'Cannot be negative');
const optionalMoney = z.preprocess((v) => (v === '' || v === null || v === undefined ? undefined : v), money.optional());
const count = (label) => z.coerce.number({ invalid_type_error: `Enter ${label}` }).int('Whole numbers only').min(0, 'Cannot be negative');
const text = (max) => z.string().trim().max(max, `Keep it under ${max} characters`);

/* ─────────────────────────── Categories ─────────────────────────── */
export const marketCategoryInput = z.object({
  name: text(60).min(2, 'Give the category a name'),
  slug: optionalSlug,
  description: text(300).optional(),
  image: imageInput.nullable().optional(),
  /** The unit new products in this category start with (staff can still change it per product). */
  defaultUnit: z.enum(PRODUCT_UNITS.values).default('piece'),
  order: z.coerce.number().int().min(0).default(0),
  published: z.boolean().default(true),
});

/* ──────────────────────────── Products ──────────────────────────── */
/** A size, colour or length a product comes in, each with its own stock. */
export const productVariantInput = z.object({
  _id: objectId.optional(),
  label: text(40).min(1, 'Name this option, e.g. "Large" or "Navy, 5 yards"'),
  sku: text(40).optional(),
  stock: count('how many are in stock'),
  /** A different price for this option (e.g. XXL), or empty to use the product's price. */
  price: optionalMoney,
});

export const productInput = z
  .object({
    name: text(100).min(2, 'Give the product a name'),
    slug: optionalSlug,
    category: objectId.or(z.literal('').transform(() => undefined)).refine(Boolean, 'Choose a category'),
    summary: text(160).optional(),
    description: text(4000).optional(),
    details: z.array(text(140).min(1)).max(12, 'Up to 12 details').default([]),
    images: z.array(imageInput).max(10, 'Up to 10 photos').default([]),
    price: money.refine((v) => v > 0, 'Enter a price above ₦0'),
    /** "Was" price, shown struck through when it is higher than the price. */
    compareAtPrice: optionalMoney,
    unit: z.enum(PRODUCT_UNITS.values).default('piece'),
    minQty: z.coerce.number().int().min(1, 'At least 1').max(PRODUCT_MAX_QTY).default(1),
    /** Stock when the product has no options; ignored when it has. */
    stock: count('how many are in stock').default(0),
    variants: z.array(productVariantInput).max(30, 'Up to 30 options').default([]),
    variantLabel: text(30).optional(),
    tags: z.array(text(30).min(1)).max(12).default([]),
    featured: z.boolean().default(false),
    published: z.boolean().default(true),
  })
  .superRefine((p, ctx) => {
    if (p.compareAtPrice !== undefined && p.compareAtPrice > 0 && p.compareAtPrice <= p.price)
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['compareAtPrice'], message: 'The "was" price should be higher than the price' });
    const seen = new Set();
    p.variants.forEach((v, i) => {
      const key = v.label.toLowerCase();
      if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['variants', i, 'label'], message: 'Two options have this name' });
      seen.add(key);
    });
  });

/** Quick stock change from the admin list: set a number, or add/remove some. */
export const productStockInput = z.object({
  variant: objectId.optional(),
  set: z.coerce.number().int().min(0).optional(),
  add: z.coerce.number().int().min(-100000).max(100000).optional(),
}).refine((v) => v.set !== undefined || v.add !== undefined, 'Give a new stock level or an amount to add');

export const adminProductQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  q: z.string().trim().max(80).optional(),
  category: objectId.optional(),
  status: z.enum(['published', 'hidden', 'low', 'out']).optional(),
});

/* ───────────────────────────── Shopping ───────────────────────────── */
export const productListQuery = z.object({
  category: z.string().trim().max(80).optional(),
  q: z.string().trim().max(80).optional(),
  min: z.coerce.number().int().min(0).optional(),
  max: z.coerce.number().int().min(0).optional(),
  inStock: z.enum(['1', 'true']).optional(),
  /** Staff picks only: the Market's edit. */
  featured: z.enum(['1', 'true']).optional(),
  sort: z.enum(PRODUCT_SORTS.values).default('featured'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(24),
});

export const cartProductInput = z.object({
  product: objectId,
  variant: objectId.optional(),
  /** "Sew it for me": cloth sold by the yard, made up into one of our styles before it's sent. */
  sewing: z
    .object({
      style: objectId,
      notes: text(300).optional(),
    })
    .optional(),
  qty: z.coerce.number().int().min(1, 'At least 1').max(PRODUCT_MAX_QTY, `Up to ${PRODUCT_MAX_QTY} at a time`).default(1),
});
