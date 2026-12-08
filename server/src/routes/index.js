import express, { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  changePasswordSchema,
  updateProfileSchema,
  updateRolesSchema,
  newsletterSchema,
  styleListQuery,
  fabricListQuery,
  adminListQuery,
  styleInput,
  fabricInput,
  collectionInput,
  tryOnAssetInput,
  tryOnJobInput,
  tryOnFeedbackInput,
  tryOnUpdateInput,
  adminUploadInput,
  paginationQuery,
  objectId,
} from '@northwear/shared/schemas';
import { ROLES } from '@northwear/shared/constants';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { ensureGuest } from '../middleware/guest.js';
import { authLimiter, publicFormLimiter, tryOnLimiter, uploadLimiter } from '../middleware/rateLimit.js';
import * as auth from '../controllers/auth.controller.js';
import * as users from '../controllers/users.controller.js';
import * as admin from '../controllers/admin.controller.js';
import * as newsletter from '../controllers/newsletter.controller.js';
import * as content from '../controllers/content.controller.js';
import * as catalogue from '../controllers/catalogue.controller.js';
import * as adminCat from '../controllers/adminCatalogue.controller.js';
import * as tryon from '../controllers/tryon.controller.js';
import * as uploads from '../controllers/uploads.controller.js';
import { localStorage } from '../services/storage/local.js';
import { mountCommerce } from './commerce.js';
import { mountMarket } from './market.js';
import { mountAcademy } from './academy.js';
import { mountCareers } from './careers.js';
import { mountSite } from './site.js';

const router = Router();

router.get('/health', (_req, res) =>
  res.json({ success: true, data: { status: 'ok', db: mongoose.connection.readyState === 1 ? 'up' : 'down' } })
);

/* ── Auth ── */
const a = Router();
a.post('/register', authLimiter, validate({ body: registerSchema }), h(auth.register));
a.post('/login', authLimiter, validate({ body: loginSchema }), h(auth.login));
a.post('/refresh', h(auth.refresh));
a.post('/logout', h(auth.logout));
a.post('/logout-all', requireAuth, h(auth.logoutAll));
a.get('/me', requireAuth, h(auth.me));
a.post('/verify-email', authLimiter, validate({ body: verifyEmailSchema }), h(auth.verifyEmail));
a.post('/resend-verification', authLimiter, requireAuth, h(auth.resendVerification));
a.post('/forgot-password', authLimiter, validate({ body: forgotPasswordSchema }), h(auth.forgotPassword));
a.post('/reset-password', authLimiter, validate({ body: resetPasswordSchema }), h(auth.resetPassword));
router.use('/auth', a);

/* ── Current user ── */
const u = Router();
u.use(requireAuth);
u.patch('/me', validate({ body: updateProfileSchema }), h(users.updateMe));
u.post('/me/password', authLimiter, validate({ body: changePasswordSchema }), h(users.changePassword));
router.use('/users', u);

/* ── Newsletter ── */
router.post('/newsletter', publicFormLimiter, validate({ body: newsletterSchema }), h(newsletter.subscribe));

/* ── Public content ── */
router.get('/content/testimonials', h(content.testimonials));
router.get('/content/faqs', h(content.faqs));

/* ── Files (local storage; Cloudinary serves its own) ── */
const crossOrigin = (_req, res, next) => (res.set('Cross-Origin-Resource-Policy', 'cross-origin'), next());
router.post('/uploads/local', uploadLimiter, uploads.receiveFile, h(uploads.uploadLocal));
router.use('/files', uploads.serveSigned);
router.use('/media', crossOrigin, express.static(localStorage.publicDir, { maxAge: '30d', immutable: true, index: false, fallthrough: false }));

/* ── Catalogue ── */
const slugParam = { params: z.object({ slug: z.string().max(120) }) };
router.get('/styles', validate({ query: styleListQuery }), h(catalogue.listStyles));
router.get('/styles/filters', h(catalogue.filters));
router.get('/styles/:slug', validate(slugParam), h(catalogue.getStyle));
router.get('/collections', h(catalogue.listCollections));
router.get('/collections/:slug', validate(slugParam), h(catalogue.getCollection));
router.get('/fabrics', validate({ query: fabricListQuery }), h(catalogue.listFabrics));
router.get('/fabrics/:slug', validate(slugParam), h(catalogue.getFabric));

/* ── Try-on ── */
const idParam = { params: z.object({ id: objectId }) };
const t = Router();
t.post('/webhook/:provider', h(tryon.webhook));
t.use(optionalAuth);
t.get('/quota', h(tryon.quota));
t.post('/upload-signature', uploadLimiter, ensureGuest, h(tryon.uploadSignature));
t.get('/photo', h(tryon.savedPhoto));
t.delete('/photo', requireAuth, h(tryon.deleteSavedPhoto));
t.delete('/photos', h(tryon.deleteAllPhotos));
t.post('/jobs', tryOnLimiter, ensureGuest, validate({ body: tryOnJobInput }), h(tryon.createJob));
t.get('/jobs', h(tryon.listJobs));
t.get('/jobs/:id', validate(idParam), h(tryon.getJob));
t.get('/jobs/:id/stream', validate(idParam), h(tryon.streamJob));
t.post('/jobs/:id/feedback', validate({ ...idParam, body: tryOnFeedbackInput }), h(tryon.feedback));
t.patch('/jobs/:id', validate({ ...idParam, body: tryOnUpdateInput }), h(tryon.updateJob));
t.post('/jobs/:id/add-to-cart', ensureGuest, validate(idParam), h(tryon.addToCart));
t.delete('/jobs/:id', validate(idParam), h(tryon.deleteJob));
router.use('/tryon', t);

/* ── Admin ── */
const ad = Router();
ad.use(requireAuth, requireRole('admin'));
ad.get('/stats', h(admin.stats));
ad.get(
  '/users',
  validate({ query: paginationQuery.extend({ role: z.enum(ROLES.values).optional() }) }),
  h(admin.listUsers)
);
ad.patch('/users/:id/roles', validate({ params: z.object({ id: objectId }), body: updateRolesSchema }), h(admin.updateUserRoles));

// Catalogue management (admin and staff)
const cat = Router();
cat.use(requireAuth, requireRole('admin', 'staff'));
cat.get('/options', h(adminCat.options));
cat.post('/uploads/signature', uploadLimiter, validate({ body: adminUploadInput }), h(adminCat.uploadSignature));
for (const [path, ctrl, input] of [
  ['styles', adminCat.styles, styleInput],
  ['fabrics', adminCat.fabrics, fabricInput],
  ['collections', adminCat.collections, collectionInput],
]) {
  cat.get(`/${path}`, validate({ query: adminListQuery }), h(ctrl.list));
  cat.get(`/${path}/:id`, validate(idParam), h(ctrl.get));
  cat.post(`/${path}`, validate({ body: input }), h(ctrl.create));
  cat.put(`/${path}/:id`, validate({ ...idParam, body: input }), h(ctrl.update));
  cat.delete(`/${path}/:id`, validate(idParam), h(ctrl.remove));
}
cat.get('/tryon-assets', validate({ query: z.object({ style: objectId.optional() }) }), h(adminCat.listAssets));
cat.post('/tryon-assets', validate({ body: tryOnAssetInput }), h(adminCat.createAsset));
cat.put('/tryon-assets/:id', validate({ ...idParam, body: tryOnAssetInput }), h(adminCat.updateAsset));
cat.delete('/tryon-assets/:id', validate(idParam), h(adminCat.deleteAsset));
cat.get('/tryon/stats', h(adminCat.tryOnStats));
/* ── Bespoke commerce: bag, checkout, orders, bookings, reviews ── */
const commerce = mountCommerce(router);

/* ── The Market: ready-made clothes, cloth by the yard, caps ── */
const market = mountMarket(router);

/* ── Academy: programmes, enrolment, workspace, certificates ── */
const academy = mountAcademy(router);

/* ── Careers: jobs, applications, recruitment ── */
const careers = mountCareers(router);

/* ── Site content, settings, credits, the admin desk and SEO ── */
const site = mountSite(router);

router.use('/admin/catalogue', cat); // before /admin, which is admin-only
router.use('/admin/market', market.admin); // admin + staff
router.use('/admin/academy', academy.admin); // admin + tutors
router.use('/admin/careers', careers.admin); // admin only
router.use('/admin/desk', site.desk); // admin, staff and tutors
router.use('/admin/site', site.admin); // admin only
router.use('/admin', commerce.admin); // admin + staff (payments ledger: admin only)
router.use('/admin', ad);

export default router;
