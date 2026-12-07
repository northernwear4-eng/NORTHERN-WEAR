/**
 * Academy admin. Admins see everything; tutors see the cohorts they teach,
 * grade their students' work and take attendance there. Programme content and
 * certificates by hand are admin only (enforced in the routes).
 */
import { Programme, Cohort, Lesson, Assignment, Enrollment, Submission, Attendance, Certificate, User, Payment } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { paginate, escapeRegex } from '../utils/paginate.js';
import { sendEmail } from '../services/email/mailer.js';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { programmeCard, cohortView, lessonView, submissionView, certificateView, enrollmentStatusLabel } from '../services/academy/serialize.js';
import { billingState, sessionKey, kanoDay, allSessions } from '../services/academy/schedule.js';
import { refreshCohortAttendance, readAttendanceCode, checkCertificate, issueCertificate, certificateStatus } from '../services/academy/progress.js';
import { withdraw, fulfilAcademyPayment, notifyWaitlist } from '../services/academy/enrolment.js';
import { renderCertificate } from '../services/academy/certificate.js';
import { newRef } from '../services/orders/checkout.js';

const isAdmin = (req) => req.user.roles.includes('admin');
const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;

/** Cohort filter for the signed-in user: tutors only see their own. */
const cohortScope = (req) => (isAdmin(req) ? {} : { tutors: req.user._id });

async function scopedCohort(req, cohortId = req.params.id) {
  const cohort = await Cohort.findOne({ _id: cohortId, ...cohortScope(req) }).populate('programme').populate('tutors', 'name email');
  if (!cohort) throw AppError.notFound('We couldn’t find that cohort.');
  return cohort;
}

async function scopedEnrollment(req, id) {
  const e = await Enrollment.findById(id);
  if (!e) throw AppError.notFound('We couldn’t find that enrolment.');
  if (!isAdmin(req) && !(await Cohort.exists({ _id: e.cohort, tutors: req.user._id }))) throw AppError.notFound('We couldn’t find that enrolment.');
  return e;
}

/* ───────────────────────── Dashboard ───────────────────────── */

export async function stats(req, res) {
  const cohorts = await Cohort.find({ ...cohortScope(req) }, '_id status capacity enrolledCount').lean();
  const ids = cohorts.map((c) => c._id);
  const enrolmentIds = (await Enrollment.find({ cohort: { $in: ids } }, '_id').lean()).map((e) => e._id);
  const monthStart = new Date(`${kanoDay().slice(0, 7)}-01T00:00:00Z`);
  const [students, toGrade, issued, owing] = await Promise.all([
    Enrollment.countDocuments({ cohort: { $in: ids }, status: 'active' }),
    Submission.countDocuments({ enrollment: { $in: enrolmentIds }, status: 'submitted' }),
    Certificate.countDocuments({ cohort: { $in: ids }, issuedAt: { $gte: monthStart }, status: 'valid' }),
    Enrollment.find({ cohort: { $in: ids }, status: 'active', balanceDue: { $gt: 0 }, nextInstalmentDue: { $lt: new Date() } }, 'balanceDue').lean(),
  ]);
  const open = cohorts.filter((c) => c.status === 'open');
  return ok(res, {
    activeStudents: students,
    toGrade,
    certificatesThisMonth: issued,
    openCohorts: open.length,
    seatsLeft: open.reduce((s, c) => s + Math.max(0, c.capacity - c.enrolledCount), 0),
    overdue: { count: owing.length, amount: owing.reduce((s, e) => s + e.balanceDue, 0) },
  });
}

/* ───────────────────────── Programmes ───────────────────────── */

export async function listProgrammes(req, res) {
  const programmes = await Programme.find({}).sort({ createdAt: 1 }).lean();
  const [cohorts, lessons, students] = await Promise.all([
    Cohort.aggregate([{ $group: { _id: '$programme', n: { $sum: 1 } } }]),
    Lesson.aggregate([{ $group: { _id: '$programme', n: { $sum: 1 } } }]),
    Enrollment.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$programme', n: { $sum: 1 } } }]),
  ]);
  const count = (rows) => new Map(rows.map((r) => [String(r._id), r.n]));
  const [c, l, s] = [count(cohorts), count(lessons), count(students)];
  return ok(res, programmes.map((p) => ({ ...programmeCard(p), published: p.published, cohorts: c.get(String(p._id)) || 0, lessons: l.get(String(p._id)) || 0, activeStudents: s.get(String(p._id)) || 0 })));
}

export async function getProgramme(req, res) {
  const p = await Programme.findById(req.params.id).lean();
  if (!p) throw AppError.notFound('We couldn’t find that programme.');
  const [lessons, assignments, cohorts] = await Promise.all([
    Lesson.find({ programme: p._id }).sort({ week: 1, order: 1 }).lean(),
    Assignment.find({ programme: p._id }).sort({ week: 1 }).lean(),
    Cohort.find({ programme: p._id }).sort({ startDate: -1 }).lean(),
  ]);
  return ok(res, {
    ...p,
    id: String(p._id),
    lessons: lessons.map((l) => ({ ...lessonView(l), content: l.content || '', videoUrl: l.videoUrl || '', attachments: l.attachments || [] })),
    assignments: assignments.map(assignmentView),
    cohorts: cohorts.map((c) => cohortView(c)),
  });
}

const assignmentView = (a) => ({
  id: String(a._id),
  week: a.week,
  title: a.title,
  brief: a.brief,
  rubric: (a.rubric || []).map(({ criterion, maxScore }) => ({ criterion, maxScore })),
  dueOffsetDays: a.dueOffsetDays,
  isPractical: a.isPractical,
  isFinalProject: a.isFinalProject,
});

export async function createProgramme(req, res) {
  const p = await Programme.create(req.body);
  return created(res, { id: String(p._id), slug: p.slug });
}

export async function updateProgramme(req, res) {
  const p = await Programme.findById(req.params.id);
  if (!p) throw AppError.notFound('We couldn’t find that programme.');
  Object.assign(p, req.body);
  await p.save();
  return ok(res, { id: String(p._id), slug: p.slug });
}

export async function removeProgramme(req, res) {
  const p = await Programme.findById(req.params.id);
  if (!p) throw AppError.notFound();
  if (await Enrollment.exists({ programme: p._id, status: 'active' }))
    throw AppError.conflict('Students are on this programme right now. Unpublish it instead, so nobody new can enrol.');
  await p.softDelete();
  return ok(res, { id: String(p._id) });
}

/* Lessons and assignments live under a programme. */
async function programmeOr404(id) {
  const p = await Programme.findById(id, '_id').lean();
  if (!p) throw AppError.notFound('We couldn’t find that programme.');
  return p;
}

export async function createLesson(req, res) {
  const p = await programmeOr404(req.params.id);
  const l = await Lesson.create({ ...req.body, programme: p._id });
  return created(res, lessonView(l));
}
export async function updateLesson(req, res) {
  const l = await Lesson.findByIdAndUpdate(req.params.lessonId, { $set: req.body }, { new: true, runValidators: true });
  if (!l) throw AppError.notFound();
  return ok(res, lessonView(l));
}
export async function removeLesson(req, res) {
  const l = await Lesson.findByIdAndDelete(req.params.lessonId);
  if (!l) throw AppError.notFound();
  await Enrollment.updateMany({ programme: l.programme }, { $pull: { 'progress.completedLessons': l._id } });
  return ok(res, { id: String(l._id) });
}

export async function createAssignment(req, res) {
  const p = await programmeOr404(req.params.id);
  const a = await Assignment.create({ ...req.body, programme: p._id });
  return created(res, assignmentView(a));
}
export async function updateAssignment(req, res) {
  const a = await Assignment.findByIdAndUpdate(req.params.assignmentId, { $set: req.body }, { new: true, runValidators: true });
  if (!a) throw AppError.notFound();
  return ok(res, assignmentView(a));
}
export async function removeAssignment(req, res) {
  if (await Submission.exists({ assignment: req.params.assignmentId }))
    throw AppError.conflict('Students have already handed this in, so it can’t be deleted. Edit it instead.');
  const a = await Assignment.findByIdAndDelete(req.params.assignmentId);
  if (!a) throw AppError.notFound();
  return ok(res, { id: String(a._id) });
}

/* ───────────────────────── Cohorts ───────────────────────── */

export async function listCohorts(req, res) {
  const filter = { ...cohortScope(req) };
  if (req.query.programme) filter.programme = req.query.programme;
  if (req.query.status) filter.status = req.query.status;
  const cohorts = await Cohort.find(filter).sort({ startDate: -1 }).populate('programme', 'title slug durationWeeks').populate('tutors', 'name').lean();
  return ok(
    res,
    cohorts.map((c) => ({
      ...cohortView(c),
      programme: c.programme ? { id: String(c.programme._id), title: c.programme.title, slug: c.programme.slug } : null,
      tutors: c.tutors.map((t) => ({ id: String(t._id), name: t.name })),
    }))
  );
}

export async function getCohort(req, res) {
  const cohort = await scopedCohort(req);
  const [enrolments, waitlist, sheets, lessonCount, assignmentList] = await Promise.all([
    Enrollment.find({ cohort: cohort._id, status: { $ne: 'pending_payment' } }).populate('user', 'name email phone avatarUrl').sort({ createdAt: 1 }).lean(),
    User.find({ _id: { $in: cohort.waitlist } }, 'name email phone').lean(),
    Attendance.find({ cohort: cohort._id }, 'sessionDate records').sort({ sessionDate: -1 }).lean(),
    Lesson.countDocuments({ programme: cohort.programme._id }),
    Assignment.find({ programme: cohort.programme._id }, '_id').lean(),
  ]);
  const ids = enrolments.map((e) => e._id);
  const [certs, subs] = await Promise.all([
    Certificate.find({ enrollment: { $in: ids } }, 'enrollment certNo status').lean(),
    Submission.aggregate([{ $match: { enrollment: { $in: ids } } }, { $group: { _id: { e: '$enrollment', s: '$status' }, n: { $sum: 1 } } }]),
  ]);
  const certFor = new Map(certs.map((c) => [String(c.enrollment), c]));
  const subsFor = new Map();
  for (const r of subs) {
    const k = String(r._id.e);
    subsFor.set(k, { ...(subsFor.get(k) || {}), [r._id.s]: r.n });
  }
  const now = new Date();
  return ok(res, {
    ...cohortView(cohort.toObject()),
    programme: { id: String(cohort.programme._id), title: cohort.programme.title, slug: cohort.programme.slug, durationWeeks: cohort.programme.durationWeeks, certificateRules: cohort.programme.certificateRules },
    tutors: cohort.tutors.map((t) => ({ id: String(t._id), name: t.name })),
    sessions: { total: allSessions(cohort).length, held: sheets.filter((s) => s.sessionDate <= now).length, recent: sheets.slice(0, 8).map((s) => ({ date: kanoDay(s.sessionDate), present: s.records.filter((r) => r.present).length })) },
    assignments: assignmentList.length,
    roster: enrolments.map((e) => {
      const billing = billingState(e, now);
      const done = e.progress?.completedLessons?.length || 0;
      const s = subsFor.get(String(e._id)) || {};
      return {
        id: String(e._id),
        status: e.status,
        statusLabel: enrollmentStatusLabel(e.status),
        name: e.details?.name || e.user?.name,
        email: e.details?.email || e.user?.email,
        phone: e.details?.phone || e.user?.phone,
        avatarUrl: e.user?.avatarUrl || null,
        progressPct: lessonCount ? Math.round((done / lessonCount) * 100) : 0,
        attendancePct: e.attendancePct || 0,
        submissions: { graded: s.graded || 0, waiting: s.submitted || 0, resubmit: s.resubmit || 0 },
        balanceDue: billing.balanceDue,
        overdue: billing.overdue,
        daysOverdue: billing.daysOverdue,
        certificate: certFor.get(String(e._id)) ? { certNo: certFor.get(String(e._id)).certNo, status: certFor.get(String(e._id)).status } : null,
        finalGrade: e.finalGrade || null,
      };
    }),
    waitlist: waitlist.map((u) => ({ id: String(u._id), name: u.name, email: u.email, phone: u.phone || null })),
  });
}

const cohortFields = (b) => ({
  ...b,
  startDate: new Date(`${b.startDate}T00:00:00Z`),
  endDate: new Date(`${b.endDate}T00:00:00Z`),
});

export async function createCohort(req, res) {
  await programmeOr404(req.body.programme);
  const c = await Cohort.create({ ...cohortFields(req.body), status: req.body.status || 'open' });
  return created(res, cohortView(c));
}

export async function updateCohort(req, res) {
  const c = await Cohort.findById(req.params.id).populate('programme', 'title slug').populate('waitlist', 'name email');
  if (!c) throw AppError.notFound();
  const wasFull = c.status === 'full' || c.enrolledCount >= c.capacity;
  const { programme: _p, ...rest } = cohortFields(req.body);
  Object.assign(c, rest);
  if (c.capacity < c.enrolledCount) throw AppError.badRequest(`${c.enrolledCount} students are already enrolled.`, { capacity: `At least ${c.enrolledCount}` });
  // More seats on a full cohort: reopen it and tell the waitlist.
  if (wasFull && c.capacity > c.enrolledCount && ['open', 'full'].includes(c.status)) c.status = 'open';
  if (c.status === 'open' && c.enrolledCount >= c.capacity) c.status = 'full';
  await c.save();
  const told = wasFull && c.status === 'open' ? await notifyWaitlist(c) : 0;
  return ok(res, { ...cohortView(c.toObject()), waitlistNotified: told });
}

/* ───────────────────────── Enrolments ───────────────────────── */

export async function listEnrollments(req, res) {
  const filter = {};
  const scope = await Cohort.find({ ...cohortScope(req) }, '_id').lean();
  filter.cohort = req.query.cohort ? (scope.some((c) => String(c._id) === req.query.cohort) ? req.query.cohort : null) : { $in: scope.map((c) => c._id) };
  if (req.query.programme) filter.programme = req.query.programme;
  filter.status = req.query.status || { $ne: 'pending_payment' };
  if (req.query.overdue) Object.assign(filter, { balanceDue: { $gt: 0 }, nextInstalmentDue: { $lt: new Date() } });
  if (req.query.q) {
    const rx = { $regex: escapeRegex(req.query.q), $options: 'i' };
    filter.$or = [{ 'details.name': rx }, { 'details.email': rx }, { 'details.phone': rx }];
  }
  const { items, meta } = await paginate(Enrollment, {
    filter,
    page: req.query.page,
    limit: req.query.limit,
    sort: req.query.sort,
    sortable: ['createdAt', 'balanceDue', 'attendancePct'],
    populate: [
      { path: 'programme', select: 'title' },
      { path: 'cohort', select: 'name startDate' },
      { path: 'user', select: 'name email phone' },
    ],
  });
  const now = new Date();
  return ok(
    res,
    items.map((e) => {
      const b = billingState(e, now);
      return {
        id: String(e._id),
        name: e.details?.name || e.user?.name,
        email: e.details?.email || e.user?.email,
        phone: e.details?.phone || e.user?.phone,
        status: e.status,
        statusLabel: enrollmentStatusLabel(e.status),
        programme: e.programme?.title,
        cohort: e.cohort ? { id: String(e.cohort._id), name: e.cohort.name } : null,
        paymentPlan: e.paymentPlan,
        fee: e.fee,
        amountPaid: e.amountPaid,
        balanceDue: b.balanceDue,
        overdue: b.overdue,
        daysOverdue: b.daysOverdue,
        attendancePct: e.attendancePct || 0,
        finalGrade: e.finalGrade || null,
        enrolledAt: e.activatedAt || e.createdAt,
        experience: e.details?.experience || null,
      };
    }),
    meta
  );
}

export async function getEnrollment(req, res) {
  const e = await scopedEnrollment(req, req.params.id);
  await e.populate([{ path: 'programme' }, { path: 'cohort' }, { path: 'user', select: 'name email phone' }]);
  const [status, subs, payments] = await Promise.all([
    certificateStatus(e, { programme: e.programme }),
    Submission.find({ enrollment: e._id }).populate('assignment', 'title week isFinalProject').lean(),
    Payment.find({ ref: { $in: e.paymentRefs } }, 'ref amount provider paidAt metadata.method').sort({ paidAt: 1 }).lean(),
  ]);
  return ok(res, {
    id: String(e._id),
    status: e.status,
    statusLabel: enrollmentStatusLabel(e.status),
    details: e.details,
    programme: { id: String(e.programme._id), title: e.programme.title },
    cohort: { id: String(e.cohort._id), name: e.cohort.name },
    billing: { ...billingState(e), fee: e.fee, amountPaid: e.amountPaid, paymentPlan: e.paymentPlan, instalments: e.instalments },
    payments: payments.map((p) => ({ ref: p.ref, amount: p.amount, provider: p.provider, method: p.metadata?.method || null, paidAt: p.paidAt })),
    attendance: { attended: status.attendance.attended, held: status.attendance.held },
    certificate: { eligible: status.eligible, checks: status.checks, grade: status.grade, issued: certificateView(status.certificate) },
    submissions: subs.map((s) => ({ ...submissionView(s), assignment: s.assignment ? { id: String(s.assignment._id), title: s.assignment.title, week: s.assignment.week } : null })),
  });
}

export async function updateEnrollment(req, res) {
  const e = await scopedEnrollment(req, req.params.id);
  if (!isAdmin(req)) throw AppError.forbidden();
  if (req.body.status === 'withdrawn') await withdraw(e);
  else if (req.body.status === 'active' && e.status === 'withdrawn') {
    const cohort = await Cohort.findById(e.cohort);
    if (cohort.enrolledCount >= cohort.capacity) throw AppError.conflict('The cohort is full. Add a seat first.');
    e.status = 'active';
    e.withdrawnAt = undefined;
    await e.save();
    await Cohort.updateOne({ _id: cohort._id }, { $inc: { enrolledCount: 1 } });
  } else if (req.body.status === 'completed') {
    e.status = 'completed';
    e.completedAt = new Date();
    await e.save();
  }
  return ok(res, { id: String(e._id), status: e.status });
}

/** Cash, transfer or POS at the workshop, recorded by an admin. */
export async function recordFeePayment(req, res) {
  const e = await scopedEnrollment(req, req.params.id);
  if (!isAdmin(req)) throw AppError.forbidden();
  if (!['active', 'completed'].includes(e.status)) throw AppError.badRequest('Only active enrolments take payments here.');
  if (req.body.amount > e.balanceDue) throw AppError.badRequest(`The balance is ${naira(e.balanceDue)}.`, { amount: `At most ${naira(e.balanceDue)}` });
  const payment = await Payment.create({
    user: e.user,
    ref: newRef('NWM'),
    provider: 'manual',
    purpose: 'enrolment',
    targetId: e._id,
    amount: req.body.amount,
    status: 'success',
    paidAt: new Date(),
    metadata: { kind: 'instalment', enrollmentId: String(e._id), method: req.body.method, note: req.body.note, recordedBy: String(req.user._id), fulfilledAt: new Date() },
  });
  const fresh = await fulfilAcademyPayment(payment);
  return created(res, { ref: payment.ref, balanceDue: fresh.balanceDue });
}

/* ───────────────────────── Grading ───────────────────────── */

export async function listSubmissions(req, res) {
  const cohorts = await Cohort.find({ ...cohortScope(req), ...(req.query.cohort ? { _id: req.query.cohort } : {}) }, '_id').lean();
  const enrolments = await Enrollment.find({ cohort: { $in: cohorts.map((c) => c._id) }, status: { $in: ['active', 'completed'] } }, '_id').lean();
  const filter = { enrollment: { $in: enrolments.map((e) => e._id) } };
  if (req.query.status) filter.status = req.query.status;
  const { items, meta } = await paginate(Submission, {
    filter,
    page: req.query.page,
    limit: req.query.limit,
    sort: req.query.sort || 'submittedAt',
    sortable: ['submittedAt', 'gradedAt'],
    defaultSort: 'submittedAt',
    populate: [
      { path: 'assignment', select: 'title week isFinalProject rubric' },
      { path: 'enrollment', select: 'details user cohort', populate: [{ path: 'cohort', select: 'name' }, { path: 'user', select: 'name' }] },
    ],
  });
  return ok(res, items.map(gradingView), meta);
}

function gradingView(s) {
  return {
    ...submissionView(s),
    assignment: s.assignment ? { id: String(s.assignment._id), title: s.assignment.title, week: s.assignment.week, isFinalProject: s.assignment.isFinalProject, rubric: (s.assignment.rubric || []).map(({ criterion, maxScore }) => ({ criterion, maxScore })) } : null,
    student: { enrollment: String(s.enrollment?._id), name: s.enrollment?.details?.name || s.enrollment?.user?.name },
    cohort: s.enrollment?.cohort ? { id: String(s.enrollment.cohort._id), name: s.enrollment.cohort.name } : null,
    // Tutors see scores and feedback while they work, whatever the status.
    scores: (s.scores || []).map(({ criterion, score, maxScore }) => ({ criterion, score, maxScore })),
    score: s.score ?? null,
    feedback: s.feedback || null,
  };
}

async function scopedSubmission(req) {
  const s = await Submission.findById(req.params.id)
    .populate('assignment')
    .populate({ path: 'enrollment', populate: [{ path: 'cohort', select: 'name tutors' }, { path: 'user', select: 'name email' }, { path: 'programme', select: 'title' }] });
  if (!s || !s.enrollment) throw AppError.notFound('We couldn’t find that submission.');
  if (!isAdmin(req) && !s.enrollment.cohort?.tutors?.some((t) => String(t) === String(req.user._id))) throw AppError.notFound('We couldn’t find that submission.');
  return s;
}

export async function getSubmission(req, res) {
  return ok(res, gradingView((await scopedSubmission(req)).toObject()));
}

export async function grade(req, res) {
  const s = await scopedSubmission(req);
  const rubric = s.assignment.rubric || [];
  const given = new Map(req.body.scores.map((x) => [x.criterion, x.score]));
  const fields = {};
  const scores = rubric.map((r, i) => {
    const score = given.get(r.criterion);
    if (score === undefined) fields[`scores.${i}.score`] = 'Score this';
    else if (score > r.maxScore) fields[`scores.${i}.score`] = `Out of ${r.maxScore}`;
    return { criterion: r.criterion, score: score ?? 0, maxScore: r.maxScore };
  });
  if (Object.keys(fields).length) throw AppError.badRequest('Check the scores.', fields);

  Object.assign(s, {
    scores,
    score: scores.reduce((t, x) => t + x.score, 0),
    maxScore: scores.reduce((t, x) => t + x.maxScore, 0),
    feedback: req.body.feedback,
    status: req.body.decision,
    gradedBy: req.user._id,
    gradedAt: new Date(),
  });
  await s.save();

  const e = s.enrollment;
  await sendEmail(e.details?.email || e.user?.email, 'assignmentGraded', {
    name: e.details?.name || e.user?.name,
    assignment: s.assignment.title,
    programme: e.programme?.title,
    decision: s.status,
    score: `${s.score}/${s.maxScore}`,
    feedback: s.feedback,
    url: `${env.CLIENT_URL}/learn/${e._id}?tab=assignments`,
  });
  const cert = s.status === 'graded' ? await checkCertificate(e._id).catch((err) => logger.error({ err }, 'Certificate check failed')) : null;
  return ok(res, { ...gradingView((await scopedSubmission(req)).toObject()), certificateIssued: cert ? cert.certNo : null });
}

/* ───────────────────────── Attendance ───────────────────────── */

async function sheetFor(cohort, day) {
  const sheet = await Attendance.findOne({ cohort: cohort._id, sessionDate: sessionKey(day) }).lean();
  const roster = await Enrollment.find({ cohort: cohort._id, status: { $in: ['active', 'completed'] } }).populate('user', 'name avatarUrl').sort({ 'details.name': 1 }).lean();
  const byId = new Map((sheet?.records || []).map((r) => [String(r.enrollment), r]));
  const isClassDay = (cohort.schedule || []).some((s) => s.day === new Date(`${day}T00:00:00Z`).getUTCDay());
  return {
    date: day,
    isClassDay,
    recorded: !!sheet,
    students: roster.map((e) => {
      const r = byId.get(String(e._id));
      return { enrollment: String(e._id), name: e.details?.name || e.user?.name, avatarUrl: e.user?.avatarUrl || null, present: !!r?.present, method: r?.method || null, at: r?.at || null };
    }),
  };
}

export async function getAttendance(req, res) {
  const cohort = await scopedCohort(req);
  return ok(res, await sheetFor(cohort, req.query.date || kanoDay()));
}

/** One scan from the tutor's camera. Marking twice is harmless. */
export async function scanAttendance(req, res) {
  const cohort = await scopedCohort(req);
  const enrollmentId = readAttendanceCode(req.body.code);
  if (!enrollmentId) throw AppError.badRequest('That isn’t a North Wear attendance pass.');
  const e = await Enrollment.findOne({ _id: enrollmentId }).populate('user', 'name');
  if (!e || String(e.cohort) !== String(cohort._id)) throw AppError.badRequest('This student isn’t in this cohort.');
  if (!['active', 'completed'].includes(e.status)) throw AppError.badRequest(`${e.details?.name || 'This student'} isn’t active on this course.`);

  const key = sessionKey(req.body.date);
  await Attendance.updateOne({ cohort: cohort._id, sessionDate: key }, { $setOnInsert: { records: [] } }, { upsert: true }).catch((err) => {
    if (err.code !== 11000) throw err;
  });
  const record = { enrollment: e._id, present: true, method: 'qr', at: new Date() };
  const pushed = await Attendance.updateOne({ cohort: cohort._id, sessionDate: key, 'records.enrollment': { $ne: e._id } }, { $push: { records: record } });
  let already = false;
  if (!pushed.modifiedCount) {
    const set = await Attendance.updateOne({ cohort: cohort._id, sessionDate: key, records: { $elemMatch: { enrollment: e._id, present: false } } }, { $set: { 'records.$.present': true, 'records.$.method': 'qr', 'records.$.at': new Date() } });
    already = !set.modifiedCount;
  }
  if (!already) await afterAttendance([e._id], cohort._id);
  return ok(res, { enrollment: String(e._id), name: e.details?.name || e.user?.name, already, sheet: await sheetFor(cohort, req.body.date) });
}

/** The tutor's checklist: saves the whole sheet for a day. QR marks are kept. */
export async function saveAttendance(req, res) {
  const cohort = await scopedCohort(req);
  const roster = new Set((await Enrollment.find({ cohort: cohort._id, status: { $in: ['active', 'completed'] } }, '_id').lean()).map((e) => String(e._id)));
  const key = sessionKey(req.body.date);
  const existing = await Attendance.findOne({ cohort: cohort._id, sessionDate: key });
  const prior = new Map((existing?.records || []).map((r) => [String(r.enrollment), r]));
  const records = req.body.records
    .filter((r) => roster.has(r.enrollment))
    .map((r) => {
      const was = prior.get(r.enrollment);
      const keep = was && was.present === r.present;
      return { enrollment: r.enrollment, present: r.present, method: keep ? was.method : 'manual', at: keep ? was.at : new Date() };
    });
  await Attendance.findOneAndUpdate({ cohort: cohort._id, sessionDate: key }, { $set: { records } }, { upsert: true });
  await afterAttendance(records.map((r) => r.enrollment), cohort._id);
  return ok(res, await sheetFor(cohort, req.body.date));
}

async function afterAttendance(enrollmentIds, cohortId) {
  await refreshCohortAttendance(cohortId);
  for (const id of enrollmentIds) await checkCertificate(id).catch((err) => logger.error({ err }, 'Certificate check failed'));
}

/* ───────────────────────── Certificates ───────────────────────── */

export async function listCertificates(req, res) {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) {
    const rx = { $regex: escapeRegex(req.query.q), $options: 'i' };
    filter.$or = [{ certNo: rx }, { 'snapshot.name': rx }, { 'snapshot.programme': rx }];
  }
  const { items, meta } = await paginate(Certificate, { filter, page: req.query.page, limit: req.query.limit, sort: req.query.sort, sortable: ['issuedAt', 'certNo'], defaultSort: '-issuedAt' });
  return ok(res, items.map(certificateView), meta);
}

/** Students who could get a certificate by hand: active or completed, none yet. */
export async function certificateCandidates(req, res) {
  const issued = (await Certificate.find({}, 'enrollment').lean()).map((c) => c.enrollment);
  const list = await Enrollment.find({ _id: { $nin: issued }, status: { $in: ['active', 'completed'] } }, 'details cohort programme attendancePct')
    .populate('programme', 'title')
    .populate('cohort', 'name')
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();
  return ok(res, list.map((e) => ({ id: String(e._id), name: e.details?.name, programme: e.programme?.title, cohort: e.cohort?.name, attendancePct: e.attendancePct || 0 })));
}

export async function issueManually(req, res) {
  const e = await Enrollment.findById(req.body.enrollment);
  if (!e || !['active', 'completed'].includes(e.status)) throw AppError.badRequest('Choose an active student.', { enrollment: 'Choose a student' });
  if (await Certificate.exists({ enrollment: e._id })) throw AppError.conflict('This student already has a certificate.');
  const status = await certificateStatus(e);
  const cert = await issueCertificate(e, { grade: req.body.grade || status.grade || 'Pass', by: req.user._id, reason: req.body.reason });
  return created(res, certificateView(cert));
}

export async function revokeCertificate(req, res) {
  const cert = await Certificate.findByIdAndUpdate(
    req.params.id,
    { $set: { status: 'revoked', revokedReason: req.body.reason, revokedAt: new Date(), revokedBy: req.user._id } },
    { new: true }
  );
  if (!cert) throw AppError.notFound();
  logger.warn({ certNo: cert.certNo, by: String(req.user._id) }, 'Certificate revoked');
  return ok(res, certificateView(cert));
}

export async function reinstateCertificate(req, res) {
  const cert = await Certificate.findByIdAndUpdate(req.params.id, { $set: { status: 'valid' }, $unset: { revokedReason: 1, revokedAt: 1, revokedBy: 1 } }, { new: true });
  if (!cert) throw AppError.notFound();
  return ok(res, certificateView(cert));
}

export async function certificatePdf(req, res) {
  const cert = await Certificate.findById(req.params.id).lean();
  if (!cert) throw AppError.notFound();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="certificate-${cert.certNo}.pdf"`);
  await renderCertificate(cert, res);
}

/** Tutors for the cohort form. */
export async function tutors(_req, res) {
  const list = await User.find({ roles: 'tutor' }, 'name email').sort({ name: 1 }).lean();
  return ok(res, list.map((u) => ({ id: String(u._id), name: u.name, email: u.email })));
}

