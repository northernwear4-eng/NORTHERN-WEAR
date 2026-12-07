/**
 * The database side of a student's progress: attendance, the certificate
 * checklist and issuing the certificate itself. `checkCertificate` runs after
 * every grade, attendance change and fee payment; it is safe to call any
 * number of times (the unique index on Certificate.enrollment has the last word).
 */
import crypto from 'node:crypto';
import { ACADEMY } from '@northwear/shared/constants';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Enrollment, Programme, Cohort, Assignment, Submission, Attendance, Certificate, User, nextSeq } from '../../models/index.js';
import { sendEmail } from '../email/mailer.js';
import { evaluateCertificate } from './rules.js';
import { kanoDay } from './schedule.js';

/* ── Attendance ── */

/** Sessions held so far for a cohort, and how many this student attended. */
export async function attendanceFor(enrollment, now = new Date()) {
  const sheets = await Attendance.find({ cohort: enrollment.cohort, sessionDate: { $lte: now } }, 'sessionDate records').lean();
  const id = String(enrollment._id);
  const attended = sheets.filter((s) => s.records.some((r) => String(r.enrollment) === id && r.present)).length;
  return { attended, held: sheets.length, sessions: sheets.map((s) => ({ date: s.sessionDate, present: s.records.some((r) => String(r.enrollment) === id && r.present) })) };
}

/** Recomputes attendancePct for every enrolment in a cohort (after a sheet changes). */
export async function refreshCohortAttendance(cohortId) {
  const enrolments = await Enrollment.find({ cohort: cohortId, status: { $in: ['active', 'completed'] } }, '_id cohort');
  for (const e of enrolments) {
    const { attended, held } = await attendanceFor(e);
    await Enrollment.updateOne({ _id: e._id }, { attendancePct: held ? Math.round((attended / held) * 100) : 0 });
  }
  return enrolments.map((e) => e._id);
}

/* ── Personal attendance pass (the QR a tutor scans) ── */

const passSig = (enrollmentId) => crypto.createHmac('sha256', env.FILE_SIGNING_SECRET).update(`attendance:${enrollmentId}`).digest('base64url').slice(0, 12);
export const attendanceCode = (enrollmentId) => `NWA1.${enrollmentId}.${passSig(enrollmentId)}`;
export function readAttendanceCode(code = '') {
  const [v, id, sig] = String(code).trim().split('.');
  if (v !== 'NWA1' || !/^[a-f\d]{24}$/i.test(id || '') || !sig) return null;
  const expected = passSig(id);
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? id : null;
}

/* ── Certificate checklist ── */

/** Everything the rule engine needs for one enrolment, loaded in parallel. */
export async function certificateStatus(enrollment, { programme, now = new Date() } = {}) {
  const [prog, assignments, submissions, attendance, certificate] = await Promise.all([
    programme || Programme.findById(enrollment.programme, 'certificateRules title').lean(),
    Assignment.find({ programme: enrollment.programme }, 'title isPractical isFinalProject week').sort({ week: 1 }).lean(),
    Submission.find({ enrollment: enrollment._id }, 'assignment status score maxScore').lean(),
    attendanceFor(enrollment, now),
    Certificate.findOne({ enrollment: enrollment._id }).lean(),
  ]);
  const byAssignment = new Map(submissions.map((s) => [String(s.assignment), s]));
  const result = evaluateCertificate({
    rules: prog?.certificateRules,
    attendance,
    assignments: assignments.map((a) => ({ id: String(a._id), title: a.title, isPractical: a.isPractical, isFinalProject: a.isFinalProject, submission: byAssignment.get(String(a._id)) || null })),
    balanceDue: enrollment.balanceDue,
  });
  return { ...result, attendance, certificate };
}

/** Issues the certificate if every rule now passes. Returns the certificate or null. */
export async function checkCertificate(enrollmentId) {
  const enrollment = await Enrollment.findById(enrollmentId);
  if (!enrollment || !['active', 'completed'].includes(enrollment.status)) return null;
  const existing = await Certificate.findOne({ enrollment: enrollment._id });
  if (existing) return existing;
  const status = await certificateStatus(enrollment);
  if (!status.eligible) return null;
  return issueCertificate(enrollment, { grade: status.grade });
}

/**
 * Creates the certificate, completes the enrolment and emails the graduate.
 * Used by the rule engine and by an admin issuing one by hand (with a reason).
 */
export async function issueCertificate(enrollment, { grade, by = null, reason = null } = {}) {
  const [user, programme, cohort] = await Promise.all([
    User.findById(enrollment.user, 'name email').lean(),
    Programme.findById(enrollment.programme, 'title').lean(),
    Cohort.findById(enrollment.cohort, 'name startDate endDate tutors').populate('tutors', 'name').lean(),
  ]);
  const year = kanoDay().slice(0, 4);
  const seq = await nextSeq(`certificate-${year}`, 0);
  const certNo = `${ACADEMY.CERT_PREFIX}-${year}-${String(seq).padStart(4, '0')}`;
  const finalGrade = grade || enrollment.finalGrade || 'Pass';

  let cert;
  try {
    cert = await Certificate.create({
      certNo,
      enrollment: enrollment._id,
      user: enrollment.user,
      programme: enrollment.programme,
      cohort: enrollment.cohort,
      grade: finalGrade,
      pdfUrl: `/api/v1/certificates/${certNo}/pdf`,
      issuedBy: by,
      manualReason: reason || undefined,
      snapshot: {
        name: enrollment.details?.name || user?.name,
        programme: programme?.title,
        cohort: cohort?.name,
        startDate: cohort?.startDate,
        endDate: cohort?.endDate,
        tutor: cohort?.tutors?.[0]?.name,
      },
    });
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.enrollment) return Certificate.findOne({ enrollment: enrollment._id }); // a parallel check won
    throw err;
  }

  await Enrollment.updateOne(
    { _id: enrollment._id },
    { $set: { status: 'completed', completedAt: enrollment.completedAt || new Date(), finalGrade } }
  );
  logger.info({ certNo, enrollment: String(enrollment._id), manual: !!by }, 'Certificate issued');

  await sendEmail(enrollment.details?.email || user?.email, 'certificateIssued', {
    name: cert.snapshot.name,
    programme: cert.snapshot.programme,
    certNo,
    grade: finalGrade,
    url: `${env.CLIENT_URL}/learn/${enrollment._id}?tab=certificate`,
    verifyUrl: `${env.CLIENT_URL}/verify/${certNo}`,
  });
  return cert;
}
