/**
 * The Market: ready-made goods sold off the shelf (clothes, cloth by the
 * yard, caps, accessories). Bought through the same bag and checkout as
 * made-to-measure garments; an order line records which kind it is.
 */
import mongoose from 'mongoose';
import { PRODUCT_UNITS } from '@northwear/shared/constants';
import { softDelete } from './plugins/softDelete.js';
import { autoSlug } from './plugins/slug.js';
import { imageSchema } from './catalogue.js';

const { Schema, model } = mongoose;

/* ─────────────────────── Category ─────────────────────── */
const marketCategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    description: String,
    image: imageSchema,
    defaultUnit: { type: String, enum: PRODUCT_UNITS.values, default: 'piece' },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);
marketCategorySchema.plugin(autoSlug);
marketCategorySchema.plugin(softDelete);
export const MarketCategory = model('MarketCategory', marketCategorySchema);

/* ─────────────────────── Product ─────────────────────── */
/** A size, colour or length, with its own stock (and optionally its own price). */
const variantSchema = new Schema({
  label: { type: String, required: true, trim: true },
  sku: String,
  stock: { type: Number, default: 0, min: 0 },
  price: { type: Number, min: 0 },
});

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    category: { type: Schema.Types.ObjectId, ref: 'MarketCategory', required: true, index: true },
    summary: String,
    description: String,
    details: [String],
    images: [imageSchema],
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: Number,
    unit: { type: String, enum: PRODUCT_UNITS.values, default: 'piece' },
    minQty: { type: Number, default: 1, min: 1 },
    /** Stock when there are no variants. With variants, each variant holds its own. */
    stock: { type: Number, default: 0, min: 0 },
    variants: [variantSchema],
    /** What the options are called on the product page: "Size", "Colour", "Length". */
    variantLabel: { type: String, default: 'Option' },
    tags: [String],
    featured: { type: Boolean, default: false, index: true },
    published: { type: Boolean, default: true, index: true },
    /** Units sold, for "Most bought" and the dashboard. */
    soldCount: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);
productSchema.index({ name: 'text', summary: 'text', description: 'text', tags: 'text' });
productSchema.index({ published: 1, category: 1, price: 1 });

/** Everything on the shelf: the product's own stock, or the sum of its options. */
productSchema.virtual('totalStock').get(function () {
  return this.variants?.length ? this.variants.reduce((n, v) => n + (v.stock || 0), 0) : this.stock || 0;
});
productSchema.plugin(autoSlug);
productSchema.plugin(softDelete);
export const Product = model('Product', productSchema);
