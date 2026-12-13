import mongoose from 'mongoose';
import {
  ORDER_STATUS,
  PAYMENT_PLAN,
  PAYMENT_STATUS,
  PAYMENT_PURPOSE,
  PAYMENT_PROVIDERS,
  APPOINTMENT_TYPES,
  APPOINTMENT_STATUS,
  DELIVERY_METHODS,
  OWN_FABRIC_HANDOVER,
  STYLE_CATEGORIES,
  STYLE_REQUEST_STATUS,
} from '@northwear/shared/constants';

const { Schema, model } = mongoose;

/* ─────────────────────────── Cart ─────────────────────────── */
/** "Sew it for me" on Market cloth: the style to make, its sewing charge, and a note for the tailor. */
const cartSewingSchema = new Schema(
  {
    style: { type: Schema.Types.ObjectId, ref: 'Style', required: true },
    price: { type: Number, required: true, min: 0 },
    notes: String,
  },
  { _id: false }
);

/** The customer's own cloth, in place of one of ours: what it is, how much they have, and how it reaches us. */
const ownFabricFields = {
  description: { type: String, required: true },
  yards: Number,
  handover: { type: String, enum: OWN_FABRIC_HANDOVER.values, default: 'dropoff' },
};
const cartOwnFabricSchema = new Schema(ownFabricFields, { _id: false });

const cartItemSchema = new Schema({
  /** 'tailored': a configured garment made to measure. 'product': a ready-made item from the Market. */
  kind: { type: String, enum: ['tailored', 'product'], default: 'tailored' },
  style: { type: Schema.Types.ObjectId, ref: 'Style' },
  product: { type: Schema.Types.ObjectId, ref: 'Product' },
  variant: { type: Schema.Types.ObjectId },
  fabric: { type: Schema.Types.ObjectId, ref: 'Fabric' },
  selections: { type: Schema.Types.Mixed, default: {} },
  monogram: String,
  measurementProfile: { type: Schema.Types.ObjectId, ref: 'MeasurementProfile' },
  qty: { type: Number, default: 1, min: 1, max: 100 },
  unitPrice: { type: Number, required: true, min: 0 },
  tryOnJob: { type: Schema.Types.ObjectId, ref: 'TryOnJob' },
  sewing: { type: cartSewingSchema, default: undefined },
  ownFabric: { type: cartOwnFabricSchema, default: undefined },
});

const cartSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', index: { unique: true, sparse: true } },
    guestId: { type: String, index: { unique: true, sparse: true } },
    items: [cartItemSchema],
  },
  { timestamps: true }
);
export const Cart = model('Cart', cartSchema);

/* ─────────────────────────── Order ────────────────────────── */
// Items are snapshots: later catalogue edits never change a placed order.
const orderItemSchema = new Schema({
  kind: { type: String, enum: ['tailored', 'product'], default: 'tailored' },
  // Market lines (snapshots, like the rest):
  product: { type: Schema.Types.ObjectId, ref: 'Product' },
  productName: String,
  productImage: String,
  variant: { type: Schema.Types.ObjectId },
  variantLabel: String,
  unit: String,
  /** Market cloth we sew: a snapshot of the style and its charge. The line then needs measurements like any garment. */
  sewing: {
    type: new Schema(
      {
        style: { type: Schema.Types.ObjectId, ref: 'Style' },
        styleName: String,
        styleImage: String,
        price: Number,
        notes: String,
      },
      { _id: false }
    ),
    default: undefined,
  },
  // Made-to-measure lines:
  style: { type: Schema.Types.ObjectId, ref: 'Style' },
  styleName: String,
  styleImage: String,
  fabric: { type: Schema.Types.ObjectId, ref: 'Fabric' },
  fabricName: String,
  /** The customer brings the cloth: no cutting until the workshop marks it received. */
  ownFabric: {
    type: new Schema(
      { ...ownFabricFields, receivedAt: Date, receivedBy: { type: Schema.Types.ObjectId, ref: 'User' } },
      { _id: false }
    ),
    default: undefined,
  },
  selections: Schema.Types.Mixed,
  selectionLabels: [String],
  monogram: String,
  measurementProfile: { type: Schema.Types.ObjectId, ref: 'MeasurementProfile' },
  measurementsSnapshot: Schema.Types.Mixed,
  qty: { type: Number, default: 1 },
  unitPrice: Number,
  lineTotal: Number,
  tryOnImage: String,
  tryOnJob: { type: Schema.Types.ObjectId, ref: 'TryOnJob' },
  measurementMode: { type: String, enum: ['profile', 'later', 'visit'], default: 'profile' },
  turnaroundDays: Number,
});

const timelineEntrySchema = new Schema(
  {
    status: { type: String, enum: ORDER_STATUS.values, required: true },
    at: { type: Date, default: Date.now },
    note: String,
    photos: [String],
    by: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false }
);

/**
 * The workshop's own log, for what the customer timeline doesn't carry: who put
 * a tailor on (or took them off) the work and who moved the promised date.
 * Append-only, so "who has this, and since when" always has an answer.
 */
const activityEntrySchema = new Schema(
  {
    type: { type: String, enum: ['assigned', 'unassigned', 'due_date'], required: true },
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: 'User' },
    staff: { type: Schema.Types.ObjectId, ref: 'Staff' },
    dueDate: Date,
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    orderNo: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: [orderItemSchema],
    subtotal: { type: Number, required: true },
    deliveryFee: { type: Number, default: 0 },
    discount: { type: Number, default: 0 },
    total: { type: Number, required: true },
    paymentPlan: { type: String, enum: PAYMENT_PLAN.values, default: 'full' },
    amountPaid: { type: Number, default: 0 },
    balanceDue: { type: Number, default: 0 },
    status: { type: String, enum: ORDER_STATUS.values, default: 'received', index: true },
    timeline: [timelineEntrySchema],
    assignedStaff: [{ type: Schema.Types.ObjectId, ref: 'Staff', index: true }],
    activity: [activityEntrySchema],
    contact: { name: String, email: String, phone: String },
    delivery: {
      method: { type: String, enum: DELIVERY_METHODS.values, default: 'pickup' },
      address: { line1: String, city: String, state: String, notes: String },
      date: Date,
    },
    appointment: { type: Schema.Types.ObjectId, ref: 'Appointment' },
    internalNotes: [{ by: { type: Schema.Types.ObjectId, ref: 'User' }, text: String, at: { type: Date, default: Date.now } }],
    dueDate: Date,
    customerNotes: String,
    /** Reminder emails sent while the order waits for measurements. */
    measurementReminders: { count: { type: Number, default: 0 }, lastAt: Date },
    reviewRequestedAt: Date,
    /** The payment that created this order (idempotency), and every payment since. */
    paymentRef: { type: String, unique: true, sparse: true },
    paymentRefs: [String],
  },
  { timestamps: true }
);
orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, updatedAt: -1 });
export const Order = model('Order', orderSchema);

/* ────────────────────────── Payment ───────────────────────── */
const paymentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    ref: { type: String, required: true, unique: true },
    provider: { type: String, enum: PAYMENT_PROVIDERS.values, default: 'paystack' },
    purpose: { type: String, enum: PAYMENT_PURPOSE.values, required: true },
    targetId: { type: Schema.Types.ObjectId, index: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'NGN' },
    status: { type: String, enum: PAYMENT_STATUS.values, default: 'pending', index: true },
    paidAt: Date,
    metadata: Schema.Types.Mixed,
    raw: Schema.Types.Mixed,
  },
  { timestamps: true }
);
export const Payment = model('Payment', paymentSchema);

/* ──────────────────────── Appointment ─────────────────────── */
const appointmentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestContact: { name: String, phone: String, email: String },
    type: { type: String, enum: APPOINTMENT_TYPES.values, required: true },
    start: { type: Date, required: true, index: true },
    end: { type: Date, required: true },
    status: { type: String, enum: APPOINTMENT_STATUS.values, default: 'confirmed', index: true },
    staff: { type: Schema.Types.ObjectId, ref: 'Staff' },
    order: { type: Schema.Types.ObjectId, ref: 'Order' },
    /** Interviews and practical tests belong to a job application. */
    application: { type: Schema.Types.ObjectId, ref: 'Application', index: true },
    location: String,
    notes: String,
    remindersSent: [String],
    address: { line1: String, city: String, state: String, notes: String },
    /** "<staffId>|<ISO start>" while the booking is active; a unique index stops double booking. */
    slotKey: { type: String, index: { unique: true, sparse: true } },
  },
  { timestamps: true }
);
appointmentSchema.pre('save', function (next) {
  const active = ['pending', 'confirmed'].includes(this.status);
  this.slotKey = active && this.staff ? `${this.staff}|${this.start.toISOString()}` : undefined;
  next();
});
export const Appointment = model('Appointment', appointmentSchema);

/* ────────────────────────── Review ────────────────────────── */
const reviewSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    style: { type: Schema.Types.ObjectId, ref: 'Style', index: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    text: { type: String, maxlength: 2000 },
    images: [String],
    approved: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);
reviewSchema.index({ user: 1, order: 1 }, { unique: true });
export const Review = model('Review', reviewSchema);

/* ────────────────────────── Counter ───────────────────────── */
// Sequential, human-friendly numbers (order NW-10234).
const counterSchema = new Schema({ _id: String, seq: Number });
export const Counter = model('Counter', counterSchema);
export async function nextSeq(name, start = 10000) {
  const doc = await Counter.findOneAndUpdate({ _id: name }, [{ $set: { seq: { $add: [{ $ifNull: ['$seq', start] }, 1] } } }], { upsert: true, new: true });
  return doc.seq;
}

/* ─────────────────────────── Draft ────────────────────────── */
// Autosaved multi-step forms for signed-in users (guests use localStorage).
const draftSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    key: { type: String, required: true },
    data: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, minimize: false }
);
draftSchema.index({ user: 1, key: 1 }, { unique: true });
draftSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 60 });
export const Draft = model('Draft', draftSchema);

/* ── Your own style ── */
const requestPhotoSchema = new Schema({ url: { type: String, required: true }, publicId: String, alt: String }, { _id: false });

/**
 * A customer's own design, to be sewn in one of our fabrics. The workshop prices it;
 * pricing creates a private Style (customFor: the customer) that goes through the bag and
 * checkout like any other, and paying for it marks the request ordered.
 */
const styleRequestSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fabric: { type: Schema.Types.ObjectId, ref: 'Fabric', required: true },
    category: { type: String, enum: STYLE_CATEGORIES.values, required: true },
    gender: { type: String, enum: ['men', 'women', 'boys', 'girls'], required: true },
    description: { type: String, required: true },
    photos: [requestPhotoSchema],
    status: { type: String, enum: STYLE_REQUEST_STATUS.values, default: 'new', index: true },
    quote: {
      price: Number,
      turnaroundDays: Number,
      message: String,
      by: { type: Schema.Types.ObjectId, ref: 'User' },
      at: Date,
    },
    declineMessage: String,
    closedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    style: { type: Schema.Types.ObjectId, ref: 'Style' },
    order: { type: Schema.Types.ObjectId, ref: 'Order' },
  },
  { timestamps: true }
);
export const StyleRequest = model('StyleRequest', styleRequestSchema);
