/** Phase 5 routes: careers, applications, and recruitment admin (ATS + staff). */
import { Router } from 'express';
import { z } from 'zod';
import {
  objectId,
  jobQuery,
  applicationInput,
  certificateCheckInput,
  jobInput,
  applicationQuery,
  applicationMoveInput,
  applicationUpdateInput,
  interviewInput,
  hireInput,
  stageEmailsInput,
  staffUpdateInput,
} from '@northwear/shared/schemas';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { ensureGuest } from '../middleware/guest.js';
import { uploadLimiter, verifyLimiter } from '../middleware/rateLimit.js';
import * as careers from '../controllers/careers.controller.js';
import * as adm from '../controllers/adminCareers.controller.js';

const id = { params: z.object({ id: objectId }) };
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function mountCareers(router) {
  /* Public + applicant */
  const c = Router();
  c.get('/jobs', validate({ query: jobQuery }), h(careers.listJobs));
  c.get('/jobs/:slug', optionalAuth, validate({ params: z.object({ slug: z.string().trim().min(1).max(160) }) }), h(careers.getJob));
  // Uploads work before sign-in (kept against this browser), so nobody is blocked mid-form.
  c.post('/uploads/signature', uploadLimiter, optionalAuth, ensureGuest, h(careers.uploadSignature));
  c.post('/cv', uploadLimiter, optionalAuth, ensureGuest, careers.receiveCv, h(careers.uploadCv));
  c.post('/certificate-check', verifyLimiter, optionalAuth, validate({ body: certificateCheckInput }), h(careers.checkCertificate));
  c.post('/applications', requireAuth, validate({ body: applicationInput }), h(careers.apply));
  c.get('/applications/mine', requireAuth, h(careers.myApplications));
  c.get('/applications/:id/cv', requireAuth, validate(id), h(careers.cvFile));
  router.use('/careers', c);

  /* Recruitment: admin only */
  const a = Router();
  a.use(requireAuth, requireRole('admin'));
  a.get('/jobs', h(adm.listJobs));
  a.post('/jobs', validate({ body: jobInput }), h(adm.createJob));
  a.get('/jobs/:id', validate(id), h(adm.getJob));
  a.put('/jobs/:id', validate({ ...id, body: jobInput }), h(adm.updateJob));
  a.delete('/jobs/:id', validate(id), h(adm.removeJob));

  a.get('/board', validate({ query: applicationQuery.pick({ job: true, verified: true }) }), h(adm.board));
  a.get('/applications', validate({ query: applicationQuery }), h(adm.listApplications));
  a.get('/applications/:id', validate(id), h(adm.getApplication));
  a.post('/applications/:id/status', validate({ ...id, body: applicationMoveInput }), h(adm.move));
  a.patch('/applications/:id', validate({ ...id, body: applicationUpdateInput }), h(adm.update));
  a.post('/applications/:id/appointments', validate({ ...id, body: interviewInput }), h(adm.schedule));
  a.post('/applications/:id/hire', validate({ ...id, body: hireInput }), h(adm.hire));
  a.get('/slots', validate({ query: z.object({ type: z.enum(['interview', 'practical_test']), from: isoDay.optional(), days: z.coerce.number().int().min(1).max(28).default(14) }) }), h(adm.slots));
  a.get('/stage-emails', h(adm.stageEmails));
  a.put('/stage-emails', validate({ body: stageEmailsInput }), h(adm.saveEmails));

  // Team management (the order screens' own /admin/staff list is separate).
  a.get('/staff', h(adm.listStaff));
  a.put('/staff/:id', validate({ ...id, body: staffUpdateInput }), h(adm.updateStaff));

  return { admin: a };
}
