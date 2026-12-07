import mongoose from 'mongoose';
import {
  PROGRAMME_LEVELS,
  PROGRAMME_MODES,
  COHORT_STATUS,
  LESSON_TYPES,
  ENROLLMENT_STATUS,
  SUBMISSION_STATUS,
  ATTENDANCE_METHODS,
  CERTIFICATE_STATUS,
} from '@northwear/shared/constants';
import { softDelete } from './plugins/softDelete.js';
import { autoSlug } from './plugins/slug.js';
import { imageSchema } from './catalogue.js';

const { Schema, model } = mongoose;

/* ───────────────────────── Programme ──────────────────────── */
const programmeSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true },
    level: { type: String, enum: PROGRAMME_LEVELS.values, default: 'beginner' },
    durationWeeks: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: PROGRAMME_MODES.values, default: 'in_person' },
    fee: { type: Number, required: true, min: 0 },
    instalmentPlan: { allowed: { type: Boolean, default: false }, parts: { type: Number, default: 1, min: 1, max: 6 } },
    summary: String,
    description: String,
    outcomes: [String],
    curriculum: [{ week: Number, title: String, topics: [String] }],
    kitIncluded: [String],
    coverImage: imageSchema,
    faqs: [{ q: String, a: String }],
    certificateRules: {
      minAttendancePct: { type: Number, default: 80 },
      mustPassAllPracticals: { type: Boolean, default: true },
      passMarkPct: { type: Number, default: 50 },
      finalProject: { type: Boolean, default: true },
    },
    published: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);
programmeSchema.plugin(autoSlug, { source: 'title' });
programmeSchema.plugin(softDelete);
export const Programme = model('Programme', programmeSchema);

/* ─────────────────────────── Cohort ───────────────────────── */
const cohortSchema = new Schema(
  {
    programme: { type: Schema.Types.ObjectId, ref: 'Programme', required: true, index: true },
    name: { type: String, required: true },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    schedule: [{ day: { type: Number, min: 0, max: 6 }, start: String, end: String }],
    location: String,
    capacity: { type: Number, required: true, min: 1 },
    enrolledCount: { type: Number, default: 0 },
    tutors: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    status: { type: String, enum: COHORT_STATUS.values, default: 'open', index: true },
    waitlist: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);
cohortSchema.virtual('seatsLeft').get(function () {
  return Math.max(0, this.capacity - this.enrolledCount);
});
export const Cohort = model('Cohort', cohortSchema);

/* ─────────────────────────── Lesson ───────────────────────── */
const lessonSchema = new Schema(
  {
    programme: { type: Schema.Types.ObjectId, ref: 'Programme', required: true, index: true },
    week: { type: Number, required: true },
    order: { type: Number, default: 0 },
    title: { type: String, required: true },
    type: { type: String, enum: LESSON_TYPES.values, default: 'reading' },
    durationMin: Number,
    content: String,
    videoUrl: String,
    attachments: [{ name: String, url: String }],
  },
  { timestamps: true }
);
lessonSchema.index({ programme: 1, week: 1, order: 1 });
export const Lesson = model('Lesson', lessonSchema);

/* ───────────────────────── Enrollment ─────────────────────── */
const enrollmentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cohort: { type: Schema.Types.ObjectId, ref: 'Cohort', required: true, index: true },
    programme: { type: Schema.Types.ObjectId, ref: 'Programme', required: true },
    status: { type: String, enum: ENROLLMENT_STATUS.values, default: 'pending_payment', index: true },
    /** Snapshot of the enrol form: who to call and how much they've sewn before. */
    details: { name: String, email: String, phone: String, experience: String, goal: String },
    paymentPlan: { type: String, enum: ['full', 'instalments'], default: 'full' },
    fee: { type: Number, default: 0 },
    /** The schedule agreed at enrolment. Part 1 is paid to secure the seat. */
    instalments: [{ n: Number, amount: Number, dueDate: Date, paidAt: Date, ref: String }],
    payments: [{ type: Schema.Types.ObjectId, ref: 'Payment' }],
    paymentRefs: [String],
    amountPaid: { type: Number, default: 0 },
    balanceDue: { type: Number, default: 0 },
    nextInstalmentDue: Date,
    remindersSent: [String],
    progress: {
      completedLessons: [{ type: Schema.Types.ObjectId, ref: 'Lesson' }],
      videoPositions: { type: Map, of: Number, default: {} },
      lastLesson: { type: Schema.Types.ObjectId, ref: 'Lesson' },
    },
    attendancePct: { type: Number, default: 0 },
    finalGrade: String,
    activatedAt: Date,
    completedAt: Date,
    withdrawnAt: Date,
  },
  { timestamps: true }
);
enrollmentSchema.index({ user: 1, cohort: 1 }, { unique: true });
export const Enrollment = model('Enrollment', enrollmentSchema);

/* ───────────────────────── Assignment ─────────────────────── */
const assignmentSchema = new Schema(
  {
    programme: { type: Schema.Types.ObjectId, ref: 'Programme', required: true, index: true },
    week: { type: Number, required: true },
    title: { type: String, required: true },
    brief: String,
    rubric: [{ criterion: String, maxScore: Number }],
    dueOffsetDays: { type: Number, default: 7 },
    isPractical: { type: Boolean, default: true },
    isFinalProject: { type: Boolean, default: false },
  },
  { timestamps: true }
);
export const Assignment = model('Assignment', assignmentSchema);

/* ───────────────────────── Submission ─────────────────────── */
const submissionSchema = new Schema(
  {
    assignment: { type: Schema.Types.ObjectId, ref: 'Assignment', required: true, index: true },
    enrollment: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true, index: true },
    images: [{ url: String, publicId: String }],
    note: String,
    submittedAt: { type: Date, default: Date.now },
    status: { type: String, enum: SUBMISSION_STATUS.values, default: 'submitted', index: true },
    scores: [{ criterion: String, score: Number, maxScore: Number }],
    score: Number,
    maxScore: Number,
    feedback: String,
    gradedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    gradedAt: Date,
    attempt: { type: Number, default: 1 },
    /** Earlier attempts, kept when a resubmission replaces them. */
    history: [
      {
        attempt: Number,
        images: [{ url: String, publicId: String }],
        note: String,
        submittedAt: Date,
        score: Number,
        maxScore: Number,
        feedback: String,
        gradedAt: Date,
      },
    ],
  },
  { timestamps: true }
);
submissionSchema.index({ assignment: 1, enrollment: 1 }, { unique: true });
export const Submission = model('Submission', submissionSchema);

/* ───────────────────────── Attendance ─────────────────────── */
const attendanceSchema = new Schema(
  {
    cohort: { type: Schema.Types.ObjectId, ref: 'Cohort', required: true, index: true },
    sessionDate: { type: Date, required: true },
    records: [
      {
        enrollment: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true },
        present: { type: Boolean, default: false },
        method: { type: String, enum: ATTENDANCE_METHODS.values, default: 'manual' },
        at: Date,
      },
    ],
  },
  { timestamps: true }
);
attendanceSchema.index({ cohort: 1, sessionDate: 1 }, { unique: true });
export const Attendance = model('Attendance', attendanceSchema);

/* ──────────────────────── Certificate ─────────────────────── */
const certificateSchema = new Schema(
  {
    certNo: { type: String, required: true, unique: true },
    enrollment: { type: Schema.Types.ObjectId, ref: 'Enrollment', required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    programme: { type: Schema.Types.ObjectId, ref: 'Programme', required: true },
    cohort: { type: Schema.Types.ObjectId, ref: 'Cohort', required: true },
    issuedAt: { type: Date, default: Date.now },
    grade: String,
    pdfUrl: String,
    status: { type: String, enum: CERTIFICATE_STATUS.values, default: 'valid', index: true },
    revokedReason: String,
    revokedAt: Date,
    revokedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    /** Set when an admin issued it by hand instead of the rule engine. */
    issuedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    manualReason: String,
    /** What was true at issue time, so the verify page never changes underneath a graduate. */
    snapshot: { name: String, programme: String, cohort: String, startDate: Date, endDate: Date, tutor: String },
  },
  { timestamps: true }
);
export const Certificate = model('Certificate', certificateSchema);
