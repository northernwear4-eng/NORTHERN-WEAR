/** Phase 4 routes: the academy, the student workspace, certificates and their admin side. */
import { Router } from 'express';
import { z } from 'zod';
import {
  objectId,
  certNo,
  enrolInput,
  lessonProgressInput,
  submissionInput,
  gradeInput,
  submissionQuery,
  attendanceQuery,
  attendanceScanInput,
  attendanceSheetInput,
  certificateIssueInput,
  certificateRevokeInput,
  certificateQuery,
  programmeInput,
  cohortInput,
  lessonInput,
  assignmentInput,
  enrollmentQuery,
  enrollmentUpdateInput,
  cohortQuery,
  manualPaymentInput,
} from '@northwear/shared/schemas';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { authLimiter, uploadLimiter, verifyLimiter } from '../middleware/rateLimit.js';
import * as academy from '../controllers/academy.controller.js';
import * as learn from '../controllers/learn.controller.js';
import * as adm from '../controllers/adminAcademy.controller.js';

const id = { params: z.object({ id: objectId }) };
const certParam = { params: z.object({ certNo }) };

export function mountAcademy(router) {
  /* Public: programmes, cohorts, enrolment, waitlist */
  const a = Router();
  a.get('/programmes', h(academy.listProgrammes));
  a.get('/programmes/:slug', optionalAuth, validate({ params: z.object({ slug: z.string().max(120) }) }), h(academy.getProgramme));
  a.get('/cohorts/:id', optionalAuth, validate(id), h(academy.getCohort));
  a.post('/cohorts/:id/enrol', requireAuth, authLimiter, validate({ ...id, body: enrolInput }), h(academy.enrol));
  a.post('/cohorts/:id/waitlist', requireAuth, validate(id), h(academy.joinWaitlist));
  a.delete('/cohorts/:id/waitlist', requireAuth, validate(id), h(academy.leaveWaitlist));
  router.use('/academy', a);

  /* Public verification (rate-limited) */
  router.get('/verify/:certNo', verifyLimiter, validate(certParam), h(academy.verify));

  /* Student workspace */
  const l = Router();
  l.use(requireAuth);
  l.get('/', h(learn.myCourses));
  l.get('/:id', validate(id), h(learn.overview));
  l.get('/:id/lessons', validate(id), h(learn.lessons));
  const lessonParam = { params: z.object({ id: objectId, lessonId: objectId }) };
  l.patch('/:id/lessons/:lessonId', validate({ ...lessonParam, body: lessonProgressInput }), h(learn.saveProgress));
  l.get('/:id/lessons/:lessonId/pattern.pdf', validate(lessonParam), h(learn.patternSheet));
  l.get('/:id/assignments', validate(id), h(learn.assignments));
  l.post('/:id/uploads/signature', uploadLimiter, validate(id), h(learn.uploadSignature));
  l.post('/:id/assignments/:assignmentId/submission', validate({ params: z.object({ id: objectId, assignmentId: objectId }), body: submissionInput }), h(learn.submit));
  l.get('/:id/attendance', validate(id), h(learn.attendancePass));
  l.post('/:id/pay', authLimiter, validate({ ...id, body: z.object({ scope: z.enum(['next', 'all']).default('next') }) }), h(learn.payFees));
  router.use('/learn', l);

  router.get('/certificates/mine', requireAuth, h(learn.myCertificates));
  router.get('/certificates/:certNo/pdf', requireAuth, validate(certParam), h(learn.certificatePdf));

  /* Admin + tutors */
  const ad = Router();
  ad.use(requireAuth, requireRole('admin', 'tutor'));
  const adminOnly = requireRole('admin');
  ad.get('/stats', h(adm.stats));
  ad.get('/tutors', h(adm.tutors));

  ad.get('/programmes', h(adm.listProgrammes));
  ad.get('/programmes/:id', validate(id), h(adm.getProgramme));
  ad.post('/programmes', adminOnly, validate({ body: programmeInput }), h(adm.createProgramme));
  ad.put('/programmes/:id', adminOnly, validate({ ...id, body: programmeInput }), h(adm.updateProgramme));
  ad.delete('/programmes/:id', adminOnly, validate(id), h(adm.removeProgramme));
  ad.post('/programmes/:id/lessons', adminOnly, validate({ ...id, body: lessonInput }), h(adm.createLesson));
  ad.put('/lessons/:lessonId', adminOnly, validate({ params: z.object({ lessonId: objectId }), body: lessonInput }), h(adm.updateLesson));
  ad.delete('/lessons/:lessonId', adminOnly, validate({ params: z.object({ lessonId: objectId }) }), h(adm.removeLesson));
  ad.post('/programmes/:id/assignments', adminOnly, validate({ ...id, body: assignmentInput }), h(adm.createAssignment));
  ad.put('/assignments/:assignmentId', adminOnly, validate({ params: z.object({ assignmentId: objectId }), body: assignmentInput }), h(adm.updateAssignment));
  ad.delete('/assignments/:assignmentId', adminOnly, validate({ params: z.object({ assignmentId: objectId }) }), h(adm.removeAssignment));

  ad.get('/cohorts', validate({ query: cohortQuery }), h(adm.listCohorts));
  ad.post('/cohorts', adminOnly, validate({ body: cohortInput }), h(adm.createCohort));
  ad.get('/cohorts/:id', validate(id), h(adm.getCohort));
  ad.put('/cohorts/:id', adminOnly, validate({ ...id, body: cohortInput }), h(adm.updateCohort));
  ad.get('/cohorts/:id/attendance', validate({ ...id, query: attendanceQuery }), h(adm.getAttendance));
  ad.put('/cohorts/:id/attendance', validate({ ...id, body: attendanceSheetInput }), h(adm.saveAttendance));
  ad.post('/cohorts/:id/attendance/scan', validate({ ...id, body: attendanceScanInput }), h(adm.scanAttendance));

  ad.get('/enrollments', validate({ query: enrollmentQuery }), h(adm.listEnrollments));
  ad.get('/enrollments/:id', validate(id), h(adm.getEnrollment));
  ad.patch('/enrollments/:id', adminOnly, validate({ ...id, body: enrollmentUpdateInput }), h(adm.updateEnrollment));
  ad.post('/enrollments/:id/payments', adminOnly, validate({ ...id, body: manualPaymentInput }), h(adm.recordFeePayment));

  ad.get('/submissions', validate({ query: submissionQuery }), h(adm.listSubmissions));
  ad.get('/submissions/:id', validate(id), h(adm.getSubmission));
  ad.post('/submissions/:id/grade', validate({ ...id, body: gradeInput }), h(adm.grade));

  ad.get('/certificates', adminOnly, validate({ query: certificateQuery }), h(adm.listCertificates));
  ad.get('/certificates/candidates', adminOnly, h(adm.certificateCandidates));
  ad.post('/certificates', adminOnly, validate({ body: certificateIssueInput }), h(adm.issueManually));
  ad.post('/certificates/:id/revoke', adminOnly, validate({ ...id, body: certificateRevokeInput }), h(adm.revokeCertificate));
  ad.post('/certificates/:id/reinstate', adminOnly, validate(id), h(adm.reinstateCertificate));
  ad.get('/certificates/:id/pdf', adminOnly, validate(id), h(adm.certificatePdf));
  return { admin: ad };
}
