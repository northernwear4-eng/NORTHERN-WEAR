/**
 * The student workspace: overview, lessons (with video resume), assignments,
 * the personal attendance pass and the certificate panel. Every route works
 * on the signed-in student's own enrolment only.
 */
import QRCode from 'qrcode';
import { WEEKDAY_LABELS } from '@northwear/shared/constants';
import { Enrollment, Lesson, Assignment, Submission, Certificate } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { storage } from '../services/storage/index.js';
import { lessonView, submissionView, certificateView, cohortView, programmeCard, imagesFrom, enrollmentStatusLabel } from '../services/academy/serialize.js';
import { billingState, nextSession, assignmentDue, currentWeek, allSessions } from '../services/academy/schedule.js';
import { certificateStatus, attendanceCode } from '../services/academy/progress.js';
import { startFeePayment } from '../services/academy/enrolment.js';
import { renderPatternSheet } from '../services/academy/pattern.js';
import { renderCertificate } from '../services/academy/certificate.js';

/** The student's own enrolment, with programme and cohort. Pending ones aren't open yet. */
async function own(req, { allowPending = false } = {}) {
  const e = await Enrollment.findOne({ _id: req.params.id, user: req.user._id })
    .populate('programme')
    .populate({ path: 'cohort', populate: { path: 'tutors', select: 'name avatarUrl' } });
  if (!e || !e.programme || !e.cohort) throw AppError.notFound('We couldn’t find that course.');
  if (e.status === 'pending_payment' && !allowPending)
    throw new AppError(402, 'PAYMENT_REQUIRED', 'Your seat isn’t confirmed yet. Finish paying to open your workspace.', { cohort: String(e.cohort._id) });
  if (e.status === 'withdrawn') throw AppError.forbidden('You withdrew from this course. Message us if that was a mistake.');
  return e;
}

const completedSet = (e) => new Set((e.progress?.completedLessons || []).map(String));

function progressOf(e, lessonTotal) {
  const done = completedSet(e).size;
  return { completed: done, total: lessonTotal, pct: lessonTotal ? Math.round((done / lessonTotal) * 100) : 0 };
}

/** Account → Learning: every course the student has, newest first. */
export async function myCourses(req, res) {
  const list = await Enrollment.find({ user: req.user._id, status: { $ne: 'pending_payment' } })
    .sort({ createdAt: -1 })
    .populate('programme', 'title slug coverImage durationWeeks level mode fee instalmentPlan summary')
    .populate('cohort')
    .lean();
  const [counts, certs] = await Promise.all([
    Lesson.aggregate([{ $match: { programme: { $in: list.map((e) => e.programme?._id).filter(Boolean) } } }, { $group: { _id: '$programme', n: { $sum: 1 } } }]),
    Certificate.find({ enrollment: { $in: list.map((e) => e._id) } }).lean(),
  ]);
  const lessonCount = new Map(counts.map((c) => [String(c._id), c.n]));
  const certFor = new Map(certs.map((c) => [String(c.enrollment), c]));
  return ok(
    res,
    list
      .filter((e) => e.programme && e.cohort)
      .map((e) => {
        const billing = billingState(e);
        const next = e.status === 'active' ? nextSession(e.cohort) : null;
        return {
          id: String(e._id),
          status: e.status,
          statusLabel: enrollmentStatusLabel(e.status),
          programme: programmeCard(e.programme),
          cohort: cohortView(e.cohort),
          progress: progressOf(e, lessonCount.get(String(e.programme._id)) || 0),
          attendancePct: e.attendancePct || 0,
          billing: { balanceDue: billing.balanceDue, overdue: billing.overdue, limited: billing.limited },
          nextSession: next ? { start: next.start, end: next.end } : null,
          certificate: certificateView(certFor.get(String(e._id))),
        };
      })
  );
}

/** The workspace overview: one request paints the whole first screen. */
export async function overview(req, res) {
  const e = await own(req);
  const now = new Date();
  const [lessonCount, assignments, submissions, cert] = await Promise.all([
    Lesson.countDocuments({ programme: e.programme._id }),
    Assignment.find({ programme: e.programme._id }).sort({ week: 1 }).lean(),
    Submission.find({ enrollment: e._id }, 'assignment status').lean(),
    certificateStatus(e, { programme: e.programme, now }),
  ]);
  const subFor = new Map(submissions.map((s) => [String(s.assignment), s]));
  const deadlines = assignments
    .map((a) => ({ id: String(a._id), title: a.title, week: a.week, dueDate: assignmentDue(e.cohort, a), isFinalProject: a.isFinalProject, status: subFor.get(String(a._id))?.status || null }))
    .filter((a) => !a.status || a.status === 'resubmit')
    .sort((a, b) => a.dueDate - b.dueDate)
    .slice(0, 4);
  const next = nextSession(e.cohort, now);
  const billing = billingState(e, now);
  const sessionsTotal = allSessions(e.cohort).length;

  return ok(res, {
    id: String(e._id),
    status: e.status,
    statusLabel: enrollmentStatusLabel(e.status),
    programme: { ...programmeCard(e.programme), curriculum: e.programme.curriculum, certificateRules: e.programme.certificateRules },
    cohort: { ...cohortView(e.cohort), tutors: e.cohort.tutors.map((t) => ({ id: String(t._id), name: t.name, avatarUrl: t.avatarUrl || null })) },
    week: currentWeek(e.cohort, e.programme.durationWeeks, now),
    progress: progressOf(e, lessonCount),
    lastLesson: e.progress?.lastLesson ? String(e.progress.lastLesson) : null,
    attendance: { attended: cert.attendance.attended, held: cert.attendance.held, total: sessionsTotal, pct: cert.attendance.held ? Math.round((cert.attendance.attended / cert.attendance.held) * 100) : null },
    nextSession: next ? { start: next.start, end: next.end, day: WEEKDAY_LABELS[new Date(`${next.day}T00:00:00Z`).getUTCDay()], location: e.cohort.location || 'North Wear Workshop, Kano' } : null,
    deadlines,
    billing: { ...billing, paymentPlan: e.paymentPlan, fee: e.fee, amountPaid: e.amountPaid, instalments: e.instalments.map(({ n, amount, dueDate, paidAt }) => ({ n, amount, dueDate, paidAt: paidAt || null })) },
    certificate: { eligible: cert.eligible, checks: cert.checks, grade: cert.grade, averagePct: cert.averagePct, summary: cert.summary, issued: certificateView(cert.certificate) },
  });
}

/** Lessons grouped by week. After the grace period, unfinished lessons wait for payment. */
export async function lessons(req, res) {
  const e = await own(req);
  const billing = billingState(e);
  const list = await Lesson.find({ programme: e.programme._id }).sort({ week: 1, order: 1 }).lean();
  const done = completedSet(e);
  const positions = e.progress?.videoPositions || new Map();
  const weeks = new Map();
  for (const l of list) {
    const completed = done.has(String(l._id));
    const view = lessonView(l, { completed, position: positions.get?.(String(l._id)) || 0, locked: billing.limited && !completed });
    if (!weeks.has(l.week)) {
      const wk = e.programme.curriculum.find((c) => c.week === l.week);
      weeks.set(l.week, { week: l.week, title: wk?.title || `Week ${l.week}`, lessons: [] });
    }
    weeks.get(l.week).lessons.push(view);
  }
  return ok(res, {
    currentWeek: currentWeek(e.cohort, e.programme.durationWeeks),
    limited: billing.limited,
    weeks: [...weeks.values()],
  });
}

export async function saveProgress(req, res) {
  const e = await own(req);
  const lesson = await Lesson.findOne({ _id: req.params.lessonId, programme: e.programme._id }, '_id').lean();
  if (!lesson) throw AppError.notFound('That lesson isn’t part of this course.');
  const update = { $set: { 'progress.lastLesson': lesson._id } };
  if (req.body.position !== undefined) update.$set[`progress.videoPositions.${lesson._id}`] = Math.floor(req.body.position);
  if (req.body.completed === true) update.$addToSet = { 'progress.completedLessons': lesson._id };
  if (req.body.completed === false) update.$pull = { 'progress.completedLessons': lesson._id };
  const fresh = await Enrollment.findByIdAndUpdate(e._id, update, { new: true }).lean();
  const total = await Lesson.countDocuments({ programme: e.programme._id });
  return ok(res, { lesson: String(lesson._id), completed: (fresh.progress.completedLessons || []).some((l) => String(l) === String(lesson._id)), progress: progressOf(fresh, total) });
}

export async function patternSheet(req, res) {
  const e = await own(req);
  const lesson = await Lesson.findOne({ _id: req.params.lessonId, programme: e.programme._id }).lean();
  if (!lesson || lesson.type !== 'pattern') throw AppError.notFound('That lesson has no pattern sheet.');
  if (billingState(e).limited && !completedSet(e).has(String(lesson._id))) throw AppError.forbidden('Settle your balance to download new patterns.');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="pattern-week-${lesson.week}-${lesson.order + 1}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  renderPatternSheet({ lesson, programme: e.programme, student: e.details?.name || req.user.name }, res);
}

/* ── Assignments ── */

export async function assignments(req, res) {
  const e = await own(req);
  const [list, subs] = await Promise.all([
    Assignment.find({ programme: e.programme._id }).sort({ week: 1, isFinalProject: 1 }).lean(),
    Submission.find({ enrollment: e._id }).lean(),
  ]);
  const subFor = new Map(subs.map((s) => [String(s.assignment), s]));
  const now = new Date();
  return ok(
    res,
    list.map((a) => {
      const sub = subFor.get(String(a._id));
      const due = assignmentDue(e.cohort, a);
      return {
        id: String(a._id),
        week: a.week,
        title: a.title,
        brief: a.brief,
        rubric: (a.rubric || []).map(({ criterion, maxScore }) => ({ criterion, maxScore })),
        maxScore: (a.rubric || []).reduce((s, r) => s + (r.maxScore || 0), 0),
        isPractical: a.isPractical,
        isFinalProject: a.isFinalProject,
        dueDate: due,
        overdue: !sub && due < now,
        submission: submissionView(sub),
        // Students can edit until it's graded, and resubmit when asked.
        canSubmit: e.status === 'active' && (!sub || sub.status !== 'graded'),
      };
    })
  );
}

export async function uploadSignature(req, res) {
  const e = await own(req);
  return ok(res, storage.uploadParams({ folder: `academy/${e._id}`, maxBytes: 10 * 1024 * 1024 }));
}

export async function submit(req, res) {
  const e = await own(req);
  if (e.status !== 'active') throw AppError.badRequest('This course is finished, so it can’t take new work.');
  const a = await Assignment.findOne({ _id: req.params.assignmentId, programme: e.programme._id }).lean();
  if (!a) throw AppError.notFound('That assignment isn’t part of this course.');
  const folder = `academy/${e._id}/`;
  if (req.body.images.some((img) => !img.startsWith(folder))) throw AppError.badRequest('Please upload your photos again.', { images: 'Upload again' });

  const images = imagesFrom(req.body.images);
  const existing = await Submission.findOne({ assignment: a._id, enrollment: e._id });
  let sub;
  if (!existing) {
    try {
      sub = await Submission.create({ assignment: a._id, enrollment: e._id, images, note: req.body.note, status: 'submitted' });
    } catch (err) {
      if (err.code === 11000) throw AppError.conflict('You submitted this in another tab. Refresh to see it.');
      throw err;
    }
  } else if (existing.status === 'graded') {
    throw AppError.conflict('This has already been graded.');
  } else if (existing.status === 'resubmit') {
    // Keep the earlier attempt and its feedback, then start a new attempt.
    existing.history.push({ attempt: existing.attempt, images: existing.images, note: existing.note, submittedAt: existing.submittedAt, score: existing.score, maxScore: existing.maxScore, feedback: existing.feedback, gradedAt: existing.gradedAt });
    Object.assign(existing, { images, note: req.body.note, status: 'submitted', attempt: existing.attempt + 1, submittedAt: new Date(), scores: [], score: undefined, feedback: undefined, gradedAt: undefined, gradedBy: undefined });
    sub = await existing.save();
  } else {
    // Still waiting for grading: replace the photos in place.
    Object.assign(existing, { images, note: req.body.note, submittedAt: new Date() });
    sub = await existing.save();
  }
  return created(res, submissionView(sub));
}

/* ── Attendance pass ── */

export async function attendancePass(req, res) {
  const e = await own(req);
  const code = attendanceCode(String(e._id));
  const [svg, cert] = await Promise.all([
    QRCode.toString(code, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1C1C1C', light: '#FFFFFF' } }),
    certificateStatus(e, { programme: e.programme }),
  ]);
  const { attended, held, sessions } = cert.attendance;
  return ok(res, {
    code,
    svg,
    name: e.details?.name || req.user.name,
    attended,
    held,
    pct: held ? Math.round((attended / held) * 100) : null,
    minPct: e.programme.certificateRules?.minAttendancePct ?? 80,
    sessions: sessions.sort((a, b) => b.date - a.date),
  });
}

/* ── Fees ── */

export async function payFees(req, res) {
  return created(res, await startFeePayment(req.user, req.params.id, req.body?.scope === 'all' ? 'all' : 'next'));
}

/* ── Certificates ── */

export async function myCertificates(req, res) {
  const list = await Certificate.find({ user: req.user._id }).sort({ issuedAt: -1 }).lean();
  return ok(res, list.map(certificateView));
}

/** The PDF: the graduate, or academy staff. Anyone else uses the public verify page. */
export async function certificatePdf(req, res) {
  const cert = await Certificate.findOne({ certNo: req.params.certNo }).lean();
  const staff = req.user.roles?.some((r) => ['admin', 'tutor'].includes(r));
  if (!cert || (!staff && String(cert.user) !== String(req.user._id))) throw AppError.notFound('We couldn’t find that certificate.');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="north-wear-certificate-${cert.certNo}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  await renderCertificate(cert, res);
}
