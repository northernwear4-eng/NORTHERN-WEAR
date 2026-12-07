import mongoose from 'mongoose';
import { TRYON_STATUS, TRYON_CATEGORIES } from '@northwear/shared/constants';

const { Schema, model } = mongoose;

const tryOnJobSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    guestId: { type: String, index: true },
    ip: String,
    personImage: { publicId: String },
    personImageHash: { type: String, index: true },
    garment: {
      tryOnAsset: { type: Schema.Types.ObjectId, ref: 'TryOnAsset' },
      style: { type: Schema.Types.ObjectId, ref: 'Style', required: true },
      fabric: { type: Schema.Types.ObjectId, ref: 'Fabric' },
      garmentImageUrl: { type: String, required: true },
      category: { type: String, enum: TRYON_CATEGORIES.values, required: true },
      usedClosestFabric: { type: Boolean, default: false },
    },
    selections: Schema.Types.Mixed,
    status: { type: String, enum: TRYON_STATUS.values, default: 'queued', index: true },
    provider: String,
    providerJobId: { type: String, index: true },
    resultImage: { url: String, publicId: String },
    error: { code: String, message: String },
    attempts: { type: Number, default: 0 },
    durationMs: Number,
    rating: { type: Number, enum: [-1, 1] },
    savedToGallery: { type: Boolean, default: true },
    convertedToCart: { type: Boolean, default: false },
    convertedToOrder: { type: Boolean, default: false },
    startedAt: Date,
    notifiedAt: Date,
    // Photos removed (retention expiry or the owner's request). The record stays, image-free, for analytics.
    purgedAt: { type: Date, default: null, index: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);
tryOnJobSchema.index({ createdAt: -1 });
export const TryOnJob = model('TryOnJob', tryOnJobSchema);
