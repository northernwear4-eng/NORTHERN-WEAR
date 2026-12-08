/** The Market: public shelves, and their admin side (admin and staff). */
import { Router } from 'express';
import { z } from 'zod';
import { objectId, marketCategoryInput, productInput, productListQuery, productStockInput, adminProductQuery } from '@northwear/shared/schemas';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import * as market from '../controllers/market.controller.js';
import * as adm from '../controllers/adminMarket.controller.js';

const id = { params: z.object({ id: objectId }) };

export function mountMarket(router) {
  router.get('/market/categories', h(market.categories));
  router.get('/market/products', validate({ query: productListQuery }), h(market.products));
  router.get('/market/sewing-styles', h(market.sewingStyles));
  router.get('/market/products/:slug', validate({ params: z.object({ slug: z.string().trim().max(120) }) }), h(market.product));

  const a = Router();
  a.use(requireAuth, requireRole('admin', 'staff'));
  a.get('/categories', h(adm.listCategories));
  a.post('/categories', validate({ body: marketCategoryInput }), h(adm.createCategory));
  a.put('/categories/:id', validate({ ...id, body: marketCategoryInput }), h(adm.updateCategory));
  a.delete('/categories/:id', validate(id), h(adm.removeCategory));
  a.get('/products', validate({ query: adminProductQuery }), h(adm.listProducts));
  a.get('/products/:id', validate(id), h(adm.getProduct));
  a.post('/products', validate({ body: productInput }), h(adm.createProduct));
  a.put('/products/:id', validate({ ...id, body: productInput }), h(adm.updateProduct));
  a.patch('/products/:id/published', validate({ ...id, body: z.object({ published: z.boolean() }) }), h(adm.setPublished));
  a.post('/products/:id/stock', validate({ ...id, body: productStockInput }), h(adm.adjustStock));
  a.delete('/products/:id', validate(id), h(adm.removeProduct));
  return { admin: a };
}
