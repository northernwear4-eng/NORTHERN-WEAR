/** Phase 6 routes: site content, settings, try-on credits, the admin desk, analytics and SEO. */
import { Router } from 'express';
import { z } from 'zod';
import {
  objectId,
  paginationQuery,
  contactInput,
  postListQuery,
  postInput,
  testimonialInput,
  faqInput,
  reorderInput,
  contactListQuery,
  contactUpdateInput,
  SETTING_KEYS,
  emailTestInput,
  creditPurchaseInput,
  searchQuery,
  analyticsQuery,
} from '@northwear/shared/schemas';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { publicFormLimiter } from '../middleware/rateLimit.js';
import { AppError } from '../utils/AppError.js';
import * as content from '../controllers/content.controller.js';
import * as tryon from '../controllers/tryon.controller.js';
import * as adm from '../controllers/adminSite.controller.js';
import * as desk from '../controllers/desk.controller.js';
import { sitemapXml, robotsTxt, shareHtml, ogImage } from '../services/seo/index.js';

const id = { params: z.object({ id: objectId }) };
const slug = { params: z.object({ slug: z.string().trim().min(1).max(160) }) };

export function mountSite(router) {
  /* Public content */
  router.get('/content/site', h(content.siteInfo));
  router.get('/content/posts', validate({ query: postListQuery }), h(content.listPosts));
  router.get('/content/posts/:slug', validate(slug), h(content.getPost));
  router.post('/content/contact', publicFormLimiter, optionalAuth, validate({ body: contactInput }), h(content.contact));

  /* Try-on credit packs */
  router.get('/tryon/credit-packs', optionalAuth, h(tryon.creditPacks));
  router.post('/tryon/credits', requireAuth, validate({ body: creditPurchaseInput }), h(tryon.buyCredits));

  /* Link previews: crawlers are sent here by the host (see client/vercel.json). */
  router.get(
    '/share',
    validate({ query: z.object({ path: z.string().max(300).default('/') }) }),
    h(async (req, res) => {
      res.set('Cache-Control', 'public, max-age=600');
      res.set('Content-Security-Policy', "default-src 'none'; img-src https:; style-src 'unsafe-inline'");
      res.type('html').send(await shareHtml(req.query.path));
    })
  );
  router.get(
    '/og/:kind/:slug.jpg',
    validate({ params: z.object({ kind: z.enum(['style', 'collection', 'fabric', 'programme', 'job', 'post', 'page']), slug: z.string().max(160) }) }),
    h(async (req, res) => {
      const jpg = await ogImage(req.params.kind, req.params.slug);
      if (!jpg) throw AppError.notFound();
      res.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.set('Cross-Origin-Resource-Policy', 'cross-origin');
      res.type('jpg').send(jpg);
    })
  );

  /* The desk: search and the bell, for everyone who works here */
  const d = Router();
  d.use(requireAuth, requireRole('admin', 'staff', 'tutor'));
  d.get('/search', validate({ query: searchQuery }), h(desk.search));
  d.get('/notifications', h(desk.notifications));
  d.post('/notifications/seen', h(desk.markSeen));

  /* Admin only: settings, content, analytics, emails */
  const a = Router();
  a.use(requireAuth, requireRole('admin'));
  a.get('/settings', h(adm.getSettings));
  a.put('/settings/:key', validate({ params: z.object({ key: z.enum(SETTING_KEYS) }), body: z.object({ value: z.any() }) }), h(adm.saveSetting));

  a.get('/posts', validate({ query: paginationQuery.extend({ status: z.enum(['published', 'draft']).optional() }) }), h(adm.listPosts));
  a.get('/posts/:id', validate(id), h(adm.getPost));
  a.post('/posts', validate({ body: postInput }), h(adm.createPost));
  a.put('/posts/:id', validate({ ...id, body: postInput }), h(adm.updatePost));
  a.delete('/posts/:id', validate(id), h(adm.removePost));

  for (const [path, ctrl, input] of [
    ['testimonials', adm.testimonials, testimonialInput],
    ['faqs', adm.faqs, faqInput],
  ]) {
    a.get(`/${path}`, h(ctrl.list));
    a.post(`/${path}`, validate({ body: input }), h(ctrl.create));
    a.put(`/${path}/order`, validate({ body: reorderInput }), h(ctrl.reorder));
    a.put(`/${path}/:id`, validate({ ...id, body: input }), h(ctrl.update));
    a.delete(`/${path}/:id`, validate(id), h(ctrl.remove));
  }

  a.get('/messages', validate({ query: contactListQuery }), h(adm.listMessages));
  a.patch('/messages/:id', validate({ ...id, body: contactUpdateInput }), h(adm.updateMessage));

  a.get('/analytics', validate({ query: analyticsQuery }), h(adm.analytics));

  a.get('/emails', h(adm.listEmails));
  a.get('/emails/:name', validate({ params: z.object({ name: z.string().max(40) }) }), h(adm.previewEmail));
  a.post('/emails/:name/test', validate({ params: z.object({ name: z.string().max(40) }), body: emailTestInput }), h(adm.sendTestEmail));

  return { desk: d, admin: a };
}

/** sitemap.xml and robots.txt live at the site root, not under /api/v1. */
export function mountSeoRoot(app) {
  app.get(
    '/sitemap.xml',
    h(async (_req, res) => {
      res.set('Cache-Control', 'public, max-age=3600');
      res.type('application/xml').send(await sitemapXml());
    })
  );
  app.get('/robots.txt', (_req, res) => {
    res.set('Cache-Control', 'public, max-age=86400');
    res.type('text/plain').send(robotsTxt());
  });
}
