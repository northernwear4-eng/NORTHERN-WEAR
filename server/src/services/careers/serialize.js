/** Shapes careers documents for the API, so every screen agrees. */
import { JOB_TYPE_LABELS, APPLICATION_STATUS_LABELS, APPLICATION_STAGES, APPOINTMENT_TYPE_LABELS } from '@northwear/shared/constants';

const id = (v) => (v ? String(v._id || v) : null);
const DAY = 86_400_000;

export function jobCard(j, now = Date.now()) {
  return {
    id: id(j),
    slug: j.slug,
    title: j.title,
    department: j.department,
    type: j.type,
    typeLabel: JOB_TYPE_LABELS[j.type],
    location: j.location,
    summary: j.summary || '',
    salaryRange: j.salaryRange || null,
    open: j.open !== false && (!j.closesAt || new Date(j.closesAt) > now),
    closesAt: j.closesAt || null,
    postedAt: j.createdAt,
    isNew: now - new Date(j.createdAt).getTime() < 14 * DAY,
  };
}

export function jobView(j) {
  return {
    ...jobCard(j),
    description: j.description || '',
    responsibilities: j.responsibilities || [],
    requirements: j.requirements || [],
    skills: j.skills || [],
  };
}

/** Where an application is, for the applicant's tracker. */
export function trackerFor(status) {
  const rejected = status === 'rejected';
  return {
    rejected,
    step: rejected ? -1 : APPLICATION_STAGES.indexOf(status),
    steps: APPLICATION_STAGES.map((s) => ({ id: s, label: APPLICATION_STATUS_LABELS[s] })),
  };
}

export const appointmentView = (a) =>
  a && {
    id: id(a),
    type: a.type,
    typeLabel: APPOINTMENT_TYPE_LABELS[a.type],
    start: a.start,
    end: a.end,
    status: a.status,
    location: a.location || null,
    notes: a.notes || null,
    staff: a.staff?.user?.name ? { id: id(a.staff), name: a.staff.user.name } : null,
  };

/** For the applicant: no ratings, no internal notes. */
export function myApplicationView(a, appointments = []) {
  const reachedAt = (s) => [...(a.stageHistory || [])].reverse().find((h) => h.status === s)?.at || null;
  return {
    id: id(a),
    job: a.job ? { id: id(a.job), slug: a.job.slug, title: a.job.title, department: a.job.department, type: a.job.type, typeLabel: JOB_TYPE_LABELS[a.job.type] } : null,
    talentPool: !a.job,
    status: a.status,
    statusLabel: APPLICATION_STATUS_LABELS[a.status],
    tracker: { ...trackerFor(a.status), reached: Object.fromEntries(APPLICATION_STAGES.map((s) => [s, reachedAt(s)])) },
    submittedAt: a.createdAt,
    updatedAt: a.updatedAt,
    verifiedGraduate: !!a.verifiedGraduate,
    portfolioCount: a.portfolioImages?.length || 0,
    hasCv: !!a.cv?.publicId,
    upcoming: appointments.filter((x) => new Date(x.end) > Date.now() && ['pending', 'confirmed'].includes(x.status)).map(appointmentView),
  };
}

/** A card on the ATS board. */
export function boardCard(a) {
  return {
    id: id(a),
    name: a.details?.name || a.user?.name,
    job: a.job ? { id: id(a.job), title: a.job.title } : null,
    status: a.status,
    rating: a.rating ?? null,
    verifiedGraduate: !!a.verifiedGraduate,
    flagged: !!a.certificateNote,
    yearsExperience: a.yearsExperience ?? null,
    location: a.location || null,
    thumb: a.portfolioImages?.[0]?.url || null,
    photos: a.portfolioImages?.length || 0,
    submittedAt: a.createdAt,
    movedAt: a.stageHistory?.at(-1)?.at || a.createdAt,
    rank: a.rank,
  };
}
