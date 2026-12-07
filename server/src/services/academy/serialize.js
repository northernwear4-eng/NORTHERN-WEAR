/** Shapes academy documents for the API, in one place so every screen agrees. */
import {
  PROGRAMME_LEVEL_LABELS,
  PROGRAMME_MODE_LABELS,
  COHORT_STATUS_LABELS,
  LESSON_TYPE_LABELS,
  ENROLLMENT_STATUS_LABELS,
  SUBMISSION_STATUS_LABELS,
} from '@northwear/shared/constants';
import { storage } from '../storage/index.js';

const id = (v) => (v ? String(v._id || v) : null);

export const seatsLeft = (c) => Math.max(0, (c.capacity || 0) - (c.enrolledCount || 0));

export function cohortView(c, { me } = {}) {
  return {
    id: id(c),
    name: c.name,
    startDate: c.startDate,
    endDate: c.endDate,
    schedule: c.schedule?.map(({ day, start, end }) => ({ day, start, end })) || [],
    location: c.location || 'North Wear Workshop, Kano',
    capacity: c.capacity,
    enrolledCount: c.enrolledCount,
    seatsLeft: seatsLeft(c),
    status: c.status,
    statusLabel: COHORT_STATUS_LABELS[c.status],
    waitlistCount: c.waitlist?.length || 0,
    onWaitlist: me ? (c.waitlist || []).some((u) => id(u) === String(me)) : false,
  };
}

export function programmeCard(p, nextCohort = null) {
  return {
    id: id(p),
    slug: p.slug,
    title: p.title,
    level: p.level,
    levelLabel: PROGRAMME_LEVEL_LABELS[p.level],
    mode: p.mode,
    modeLabel: PROGRAMME_MODE_LABELS[p.mode],
    durationWeeks: p.durationWeeks,
    fee: p.fee,
    instalmentPlan: { allowed: !!p.instalmentPlan?.allowed, parts: p.instalmentPlan?.parts || 1 },
    summary: p.summary,
    coverImage: p.coverImage || null,
    nextCohort: nextCohort ? cohortView(nextCohort) : null,
  };
}

export function lessonView(l, { completed = false, position = 0, locked = false } = {}) {
  return {
    id: id(l),
    week: l.week,
    order: l.order,
    title: l.title,
    type: l.type,
    typeLabel: LESSON_TYPE_LABELS[l.type],
    durationMin: l.durationMin || null,
    completed,
    position,
    locked,
    // Locked lessons keep their title so students can see what's coming.
    content: locked ? null : l.content || '',
    videoUrl: locked ? null : l.videoUrl || null,
    attachments: locked ? [] : (l.attachments || []).map(({ name, url }) => ({ name, url })),
    hasPatternSheet: l.type === 'pattern' && !locked,
  };
}

export function submissionView(s) {
  if (!s) return null;
  return {
    id: id(s),
    status: s.status,
    statusLabel: SUBMISSION_STATUS_LABELS[s.status],
    images: (s.images || []).map((i) => ({ url: i.url, publicId: i.publicId })),
    note: s.note || '',
    submittedAt: s.submittedAt || s.createdAt,
    attempt: s.attempt || 1,
    scores: s.status === 'submitted' ? [] : (s.scores || []).map(({ criterion, score, maxScore }) => ({ criterion, score, maxScore })),
    score: s.status === 'submitted' ? null : s.score ?? null,
    maxScore: s.maxScore ?? null,
    feedback: s.status === 'submitted' ? null : s.feedback || null,
    gradedAt: s.gradedAt || null,
    history: (s.history || []).map((h) => ({ attempt: h.attempt, images: h.images?.map((i) => ({ url: i.url })) || [], note: h.note, submittedAt: h.submittedAt, score: h.score, maxScore: h.maxScore, feedback: h.feedback })),
  };
}

export function certificateView(c) {
  if (!c) return null;
  return {
    id: id(c),
    certNo: c.certNo,
    status: c.status,
    grade: c.grade,
    issuedAt: c.issuedAt,
    name: c.snapshot?.name,
    programme: c.snapshot?.programme,
    cohort: c.snapshot?.cohort,
    startDate: c.snapshot?.startDate,
    endDate: c.snapshot?.endDate,
    revokedReason: c.status === 'revoked' ? c.revokedReason : null,
    revokedAt: c.revokedAt || null,
    manual: !!c.issuedBy,
    enrollment: id(c.enrollment),
    pdfUrl: `/certificates/${encodeURIComponent(c.certNo)}/pdf`,
  };
}

export const enrollmentStatusLabel = (s) => ENROLLMENT_STATUS_LABELS[s];

/** Turns the storage ids from a signed upload into stored image records. */
export const imagesFrom = (ids) => ids.map((publicId) => ({ publicId, url: storage.publicUrl(publicId) }));
