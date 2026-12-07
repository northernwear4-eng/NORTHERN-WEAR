import mongoose from 'mongoose';
import { JOB_TYPES, APPLICATION_STATUS } from '@northwear/shared/constants';
import { softDelete } from './plugins/softDelete.js';
import { autoSlug } from './plugins/slug.js';

const { Schema, model } = mongoose;

const jobSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    department: { type: String, required: true, index: true },
    type: { type: String, enum: JOB_TYPES.values, required: true, index: true },
    location: { type: String, required: true, index: true },
    summary: String,
    description: String,
    responsibilities: [String],
    requirements: [String],
    skills: [String],
    salaryRange: String,
    open: { type: Boolean, default: true, index: true },
    closesAt: Date,
  },
  { timestamps: true }
);
jobSchema.plugin(autoSlug, { source: 'title' });
jobSchema.plugin(softDelete);
export const Job = model('Job', jobSchema);

const applicationSchema = new Schema(
  {
    job: { type: Schema.Types.ObjectId, ref: 'Job', default: null, index: true }, // null = talent pool
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    /** Contact details as given on the form (may differ from the account). */
    details: { name: String, email: String, phone: String },
    phone: String,
    location: String,
    cvUrl: String,
    /** A private PDF, only reachable through the API by the applicant and the team. */
    cv: { publicId: String, name: String, size: Number },
    portfolioImages: [{ url: String, publicId: String, caption: String }],
    yearsExperience: { type: Number, min: 0, max: 60 },
    skills: [String],
    coverNote: { type: String, maxlength: 3000 },
    certificateId: { type: Schema.Types.ObjectId, ref: 'Certificate' },
    certNo: String,
    verifiedGraduate: { type: Boolean, default: false, index: true },
    /** Why a certificate number didn't earn the badge (revoked, another person's), for the team to check. */
    certificateNote: String,
    status: { type: String, enum: APPLICATION_STATUS.values, default: 'applied', index: true },
    stageHistory: [{ status: String, at: { type: Date, default: Date.now }, by: { type: Schema.Types.ObjectId, ref: 'User' }, emailed: Boolean }],
    /** Board order within a column; lower first. */
    rank: { type: Number, default: () => Date.now() },
    hiredStaff: { type: Schema.Types.ObjectId, ref: 'Staff' },
    rating: { type: Number, min: 0, max: 5 },
    notes: [{ by: { type: Schema.Types.ObjectId, ref: 'User' }, text: String, at: { type: Date, default: Date.now } }],
  },
  { timestamps: true }
);
applicationSchema.index({ job: 1, user: 1 }, { unique: true, partialFilterExpression: { job: { $type: 'objectId' } } });
export const Application = model('Application', applicationSchema);
