import mongoose from 'mongoose';
import { STYLE_CATEGORIES, GENDERS, TRYON_CATEGORIES } from '@northwear/shared/constants';
import { softDelete } from './plugins/softDelete.js';
import { autoSlug } from './plugins/slug.js';

const { Schema, model } = mongoose;

/** Image stored on Cloudinary (or an external URL in seed data). */
export const imageSchema = new Schema(
  { url: { type: String, required: true }, publicId: String, alt: String, width: Number, height: Number },
  { _id: false }
);

/* ──────────────────────── Collection ──────────────────────── */
const collectionSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    description: String,
    coverImage: imageSchema,
    styles: [{ type: Schema.Types.ObjectId, ref: 'Style' }],
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
collectionSchema.plugin(autoSlug);
collectionSchema.plugin(softDelete);
export const Collection = model('Collection', collectionSchema);

/* ─────────────────────────── Style ────────────────────────── */
const optionSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    priceDelta: { type: Number, default: 0 },
    image: String,
    description: String,
  },
  { _id: false }
);

const optionGroupSchema = new Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, enum: ['single', 'multi'], default: 'single' },
    required: { type: Boolean, default: true },
    options: [optionSchema],
  },
  { _id: false }
);

const styleSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    category: { type: String, enum: STYLE_CATEGORIES.values, required: true, index: true },
    gender: { type: String, enum: GENDERS.values, required: true, index: true },
    occasions: [{ type: String, index: true }],
    basePrice: { type: Number, required: true, min: 0 },
    /** Making charge for Market cloth ("sew it for me"); unset uses SEWING_RATES for the category. */
    sewingPrice: { type: Number, min: 0 },
    turnaroundDays: { type: Number, default: 14 },
    images: [imageSchema],
    description: String,
    details: [String],
    optionGroups: [optionGroupSchema],
    allowedFabrics: [{ type: Schema.Types.ObjectId, ref: 'Fabric' }],
    defaultFabric: { type: Schema.Types.ObjectId, ref: 'Fabric' },
    tryOnEnabled: { type: Boolean, default: false, index: true },
    featured: { type: Boolean, default: false },
    published: { type: Boolean, default: true, index: true },
    /**
     * Set on a style made for one customer from their own design (a priced StyleRequest).
     * Such a style is never published: only that customer can put it in their bag.
     */
    customFor: { type: Schema.Types.ObjectId, ref: 'User', index: { sparse: true } },
  },
  { timestamps: true }
);
styleSchema.index({ name: 'text', description: 'text' });
styleSchema.index({ basePrice: 1 });
styleSchema.plugin(autoSlug);
styleSchema.plugin(softDelete);
export const Style = model('Style', styleSchema);

/* ────────────────────────── Fabric ────────────────────────── */
const fabricSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    material: { type: String, required: true, index: true },
    colourFamily: { type: String, index: true },
    hex: String,
    pattern: { type: String, default: 'plain' },
    weight: String,
    origin: String,
    description: String,
    pricePerYard: { type: Number, required: true, min: 0 },
    images: [imageSchema],
    swatch: imageSchema,
    stock: { type: Number, default: 0 },
    lowStockAt: { type: Number, default: 10 },
    published: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
fabricSchema.plugin(autoSlug);
fabricSchema.plugin(softDelete);
export const Fabric = model('Fabric', fabricSchema);

/* ──────────────────────── TryOnAsset ──────────────────────── */
// A clean, front-facing garment image on a plain background that the AI
// try-on provider dresses the customer in.
const tryOnAssetSchema = new Schema(
  {
    style: { type: Schema.Types.ObjectId, ref: 'Style', required: true, index: true },
    fabric: { type: Schema.Types.ObjectId, ref: 'Fabric', default: null },
    garmentImageUrl: { type: String, required: true },
    garmentPublicId: String,
    category: { type: String, enum: TRYON_CATEGORIES.values, required: true },
    isDefault: { type: Boolean, default: false },
    notes: String,
  },
  { timestamps: true }
);
tryOnAssetSchema.index({ style: 1, fabric: 1 });
export const TryOnAsset = model('TryOnAsset', tryOnAssetSchema);

/* ──────────────────────── SavedDesign ─────────────────────── */
const savedDesignSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    style: { type: Schema.Types.ObjectId, ref: 'Style', required: true },
    fabric: { type: Schema.Types.ObjectId, ref: 'Fabric' },
    selections: { type: Schema.Types.Mixed, default: {} },
    monogram: String,
    previewUrl: String,
    name: { type: String, trim: true, maxlength: 60 },
  },
  { timestamps: true }
);
export const SavedDesign = model('SavedDesign', savedDesignSchema);
