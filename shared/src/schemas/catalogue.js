import { z } from 'zod';
import { STYLE_CATEGORIES, GENDERS, TRYON_CATEGORIES, PAGINATION } from '../constants.js';
import { objectId } from './common.js';

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Lowercase letters, numbers and dashes only');
const key = z.string().trim().regex(/^[a-z0-9_]+$/, 'Lowercase letters, numbers and underscores only');
const money = z.coerce.number().int('Whole naira only').min(0, 'Cannot be negative');

export const imageInput = z.object({
  url: z.string().trim().min(1, 'Image URL is required'),
  publicId: z.string().optional(),
  alt: z.string().trim().max(160).optional(),
});

export const optionGroupInput = z.object({
  key,
  label: z.string().trim().min(1, 'Label is required'),
  type: z.enum(['single', 'multi']).default('single'),
  required: z.boolean().default(true),
  options: z
    .array(z.object({ key, label: z.string().trim().min(1, 'Label is required'), priceDelta: z.coerce.number().int().default(0), description: z.string().optional() }))
    .min(1, 'Add at least one option'),
});

export const styleInput = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  slug: slug.optional().or(z.literal('').transform(() => undefined)),
  category: z.enum(STYLE_CATEGORIES.values),
  gender: z.enum(GENDERS.values),
  occasions: z.array(z.string()).default([]),
  basePrice: money,
  /** Making charge when the customer's cloth comes from the Market; empty uses the rate for the garment type. */
  // An emptied box sends null, which clears an override (undefined would leave the old one in place).
  sewingPrice: z.preprocess((v) => (v === '' ? null : v), money.nullable().optional()),
  turnaroundDays: z.coerce.number().int().min(1).max(120).default(14),
  description: z.string().trim().max(2000).optional(),
  details: z.array(z.string().trim().min(1)).default([]),
  images: z.array(imageInput).default([]),
  optionGroups: z.array(optionGroupInput).default([]),
  allowedFabrics: z.array(objectId).default([]),
  defaultFabric: objectId.nullable().optional(),
  tryOnEnabled: z.boolean().default(false),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
});

export const fabricInput = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  slug: slug.optional().or(z.literal('').transform(() => undefined)),
  material: z.string().trim().min(2, 'Material is required').max(40),
  colourFamily: z.string().trim().max(30).optional(),
  hex: z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a hex colour like #1F4D3A').optional(),
  pattern: z.string().trim().max(30).default('plain'),
  origin: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  pricePerYard: money,
  stock: z.coerce.number().int().min(0).default(0),
  lowStockAt: z.coerce.number().int().min(0).default(10),
  images: z.array(imageInput).default([]),
  // A close-up of the cloth. When set, it stands in for the drawn colour + pattern everywhere.
  swatch: imageInput.nullable().optional(),
  published: z.boolean().default(true),
});

export const collectionInput = z.object({
  name: z.string().trim().min(2, 'Name is required').max(80),
  slug: slug.optional().or(z.literal('').transform(() => undefined)),
  description: z.string().trim().max(1000).optional(),
  coverImage: imageInput.nullable().optional(),
  styles: z.array(objectId).default([]),
  order: z.coerce.number().int().default(0),
  published: z.boolean().default(true),
});

export const tryOnAssetInput = z.object({
  style: objectId,
  fabric: objectId.nullable().optional(),
  garmentImageUrl: z.string().trim().min(1, 'Upload a garment image'),
  garmentPublicId: z.string().optional(),
  category: z.enum(TRYON_CATEGORIES.values),
  isDefault: z.boolean().default(false),
  notes: z.string().trim().max(500).optional(),
});

export const styleListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12),
  q: z.string().trim().max(80).optional(),
  category: z.string().optional(), // comma-separated
  gender: z.string().optional(),
  occasion: z.string().optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  collection: z.string().optional(), // slug
  tryOn: z.enum(['true', 'false']).optional(),
  sort: z.enum(['featured', 'newest', 'price_asc', 'price_desc']).default('featured'),
});

export const adminListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGINATION.MAX_LIMIT).default(20),
  q: z.string().trim().max(80).optional(),
  sort: z.string().trim().max(40).optional(),
});

export const tryOnJobInput = z.object({
  personImage: z.object({ publicId: z.string().min(5).max(200), hash: z.string().regex(/^[a-f0-9]{64}$/).optional() }),
  styleId: objectId,
  fabricId: objectId.nullable().optional(),
  selections: z.record(z.union([z.string(), z.array(z.string())])).optional(),
  consent: z.boolean().optional(),
  savePhoto: z.boolean().optional(),
});

export const tryOnFeedbackInput = z.object({ rating: z.union([z.literal(1), z.literal(-1)]) });
export const tryOnUpdateInput = z.object({ savedToGallery: z.boolean() });
export const uploadSignatureInput = z.object({ purpose: z.enum(['tryon']).default('tryon') });
export const adminUploadInput = z.object({ folder: z.enum(['styles', 'fabrics', 'collections', 'tryon-assets', 'academy', 'journal', 'home', 'market']) });
export const fabricListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  material: z.string().optional(),
  colour: z.string().optional(),
  pattern: z.string().optional(),
  style: z.string().optional(),
});
