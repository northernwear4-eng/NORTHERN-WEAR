import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { ROLES, MEASUREMENT_UNITS, MEASUREMENT_SOURCES, GENDERS, MEASUREMENT_FIELDS } from '@northwear/shared/constants';

const { Schema, model } = mongoose;
const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 12;

/* ─────────────────────────── User ─────────────────────────── */
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    avatarUrl: String,
    roles: { type: [{ type: String, enum: ROLES.values }], default: ['customer'], index: true },
    emailVerified: { type: Boolean, default: false },
    /** Bumped on password change / "sign out everywhere": invalidates every access + refresh token. */
    refreshTokenVersion: { type: Number, default: 0 },
    notificationPrefs: {
      email: {
        orders: { type: Boolean, default: true },
        academy: { type: Boolean, default: true },
        marketing: { type: Boolean, default: false },
      },
      sms: {
        orders: { type: Boolean, default: true },
        reminders: { type: Boolean, default: true },
      },
      whatsapp: { orders: { type: Boolean, default: false } },
    },
    tryOnCredits: { type: Number, default: 0, min: 0 },
    /** Payment refs already turned into credits: a webhook delivered twice adds them once. */
    tryOnCreditRefs: { type: [String], select: false },
    /** Admin desk: the bell shows what happened after this. */
    notificationsSeenAt: Date,
    wishlist: [{ type: Schema.Types.ObjectId, ref: 'Style' }],
    consent: {
      tryOnPhotos: { type: Boolean, default: false },
      at: Date,
    },
    /** The full-body photo the user chose to reuse for try-ons (private Cloudinary asset). */
    tryOnPhoto: { url: String, publicId: String, uploadedAt: Date },
    emailVerifyTokenHash: { type: String, select: false },
    emailVerifyExpires: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    lastLoginAt: Date,
    disabledAt: Date,
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.emailVerifyTokenHash;
        delete ret.emailVerifyExpires;
        delete ret.passwordResetTokenHash;
        delete ret.passwordResetExpires;
        delete ret.refreshTokenVersion;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ name: 'text', email: 'text' });

userSchema.methods.setPassword = async function (plain) {
  this.passwordHash = await bcrypt.hash(plain, BCRYPT_ROUNDS);
};
userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};
userSchema.methods.hasRole = function (...roles) {
  return this.roles.some((r) => roles.includes(r));
};

/** Public shape sent to the client. */
export const toPublicUser = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  phone: u.phone || null,
  avatarUrl: u.avatarUrl || null,
  roles: u.roles,
  emailVerified: !!u.emailVerified,
  notificationPrefs: u.notificationPrefs,
  tryOnCredits: u.tryOnCredits ?? 0,
  consent: u.consent,
  createdAt: u.createdAt,
});

export const User = model('User', userSchema);

/* ─────────────────────── RefreshToken ─────────────────────── */
// Each login starts a "family". Every refresh rotates the token within that
// family; presenting an already-rotated token revokes the whole family.
const refreshTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    replacedByHash: String,
    userAgent: String,
    ip: String,
  },
  { timestamps: true }
);
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RefreshToken = model('RefreshToken', refreshTokenSchema);

/* ──────────────────── MeasurementProfile ──────────────────── */
const measurementValues = Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f, { type: Number, min: 0, max: 400 }]));

const measurementProfileSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, required: true, trim: true, maxlength: 40 },
    unit: { type: String, enum: MEASUREMENT_UNITS.values, default: 'cm' },
    gender: { type: String, enum: GENDERS.values, default: 'men' },
    values: measurementValues,
    source: { type: String, enum: MEASUREMENT_SOURCES.values, default: 'self' },
    takenBy: { type: Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String, maxlength: 1000 },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);
export const MeasurementProfile = model('MeasurementProfile', measurementProfileSchema);

/* ─────────────────────────── Staff ────────────────────────── */
const staffSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    title: { type: String, required: true, trim: true },
    skills: [{ type: String, trim: true }],
    bio: String,
    photoUrl: String,
    /** Weekly availability used by the booking calendar. day: 0 (Sun) – 6 (Sat). */
    availability: [{ day: { type: Number, min: 0, max: 6 }, start: String, end: String }],
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
export const Staff = model('Staff', staffSchema);
