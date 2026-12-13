/** Phase 3 routes: measurements, bag, checkout, orders, bookings, reviews and their admin side. */
import { Router } from 'express';
import { z } from 'zod';
import {
  objectId,
  paginationQuery,
  measurementProfileInput,
  savedDesignInput,
  draftInput,
  draftKey,
  cartItemInput,
  cartItemUpdate,
  cartProductInput,
  checkoutInput,
  slotsQuery,
  appointmentInput,
  appointmentListQuery,
  appointmentUpdate,
  attachMeasurementsInput,
  orderStatusInput,
  orderBulkStatusInput,
  orderUpdateInput,
  orderNoteInput,
  recordMeasurementsInput,
  adminOrderQuery,
  adminPaymentQuery,
  reviewInput,
  reviewModerateInput,
  adminReviewQuery,
  manualPaymentInput,
  wishlistMergeInput,
  customerOrdersQuery,
  mockPaymentInput,
  styleRequestInput,
  styleQuoteInput,
  styleDeclineInput,
} from '@northwear/shared/schemas';
import { STYLE_REQUEST_STATUS } from '@northwear/shared/constants';
import { asyncHandler as h } from '../utils/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { ensureGuest } from '../middleware/guest.js';
import { publicFormLimiter, uploadLimiter, authLimiter } from '../middleware/rateLimit.js';
import * as cart from '../controllers/cart.controller.js';
import * as account from '../controllers/account.controller.js';
import * as checkout from '../controllers/checkout.controller.js';
import * as orders from '../controllers/orders.controller.js';
import * as appts from '../controllers/appointments.controller.js';
import * as reviews from '../controllers/reviews.controller.js';
import * as adm from '../controllers/adminOrders.controller.js';
import * as styleReq from '../controllers/styleRequests.controller.js';

const id = { params: z.object({ id: objectId }) };
const refParam = { params: z.object({ ref: z.string().regex(/^[A-Z0-9_]{6,60}$/i) }) };

export function mountCommerce(router) {
  /* Bag (guests too) */
  const c = Router();
  c.use(optionalAuth);
  c.get('/', h(cart.getCart));
  c.post('/items', ensureGuest, validate({ body: cartItemInput }), h(cart.addItem));
  c.post('/products', ensureGuest, validate({ body: cartProductInput }), h(cart.addProduct));
  c.patch('/items/:itemId', validate({ params: z.object({ itemId: objectId }), body: cartItemUpdate }), h(cart.updateItem));
  c.delete('/items/:itemId', validate({ params: z.object({ itemId: objectId }) }), h(cart.removeItem));
  c.delete('/', h(cart.clearCart));
  router.use('/cart', c);

  /* Measurement profiles */
  const m = Router();
  m.use(requireAuth);
  m.get('/', h(account.listMeasurements));
  m.post('/', validate({ body: measurementProfileInput }), h(account.createMeasurement));
  m.put('/:id', validate({ ...id, body: measurementProfileInput }), h(account.updateMeasurement));
  m.post('/:id/default', validate(id), h(account.setDefaultMeasurement));
  m.delete('/:id', validate(id), h(account.deleteMeasurement));
  router.use('/measurements', m);

  /* Wishlist, saved designs, drafts */
  const styleParam = { params: z.object({ styleId: objectId }) };
  router.get('/wishlist', requireAuth, h(account.getWishlist));
  router.post('/wishlist/merge', requireAuth, validate({ body: wishlistMergeInput }), h(account.mergeWishlist));
  router.put('/wishlist/:styleId', requireAuth, validate(styleParam), h(account.addToWishlist));
  router.delete('/wishlist/:styleId', requireAuth, validate(styleParam), h(account.removeFromWishlist));

  const d = Router();
  d.use(requireAuth);
  d.get('/', h(account.listDesigns));
  d.post('/', validate({ body: savedDesignInput }), h(account.createDesign));
  d.patch('/:id', validate({ ...id, body: savedDesignInput.partial() }), h(account.updateDesign));
  d.delete('/:id', validate(id), h(account.deleteDesign));
  router.use('/designs', d);

  const keyParam = { params: z.object({ key: draftKey }) };
  router.get('/drafts/:key', requireAuth, validate(keyParam), h(account.getDraft));
  router.put('/drafts/:key', requireAuth, validate({ ...keyParam, body: draftInput }), h(account.saveDraft));
  router.delete('/drafts/:key', requireAuth, validate(keyParam), h(account.deleteDraft));

  /* Checkout + payments */
  router.get('/checkout', requireAuth, h(checkout.checkoutInfo));
  router.post('/checkout', requireAuth, authLimiter, validate({ body: checkoutInput }), h(checkout.checkout));
  router.get('/payments/:ref', requireAuth, validate(refParam), h(checkout.paymentStatus));
  router.post('/payments/:ref/cancel', requireAuth, validate(refParam), h(checkout.cancelPayment));
  router.post('/payments/:ref/mock', requireAuth, validate({ ...refParam, body: mockPaymentInput }), h(checkout.mockComplete));

  /* Orders (customer) */
  router.get('/orders/:id/stream', optionalAuth, validate(id), h(orders.streamOrder));
  const o = Router();
  o.use(requireAuth);
  o.get('/', validate({ query: customerOrdersQuery }), h(orders.listOrders));
  o.get('/:id', validate(id), h(orders.getOrder));
  o.get('/:id/invoice.pdf', validate(id), h(orders.invoice));
  o.post('/:id/measurements', validate({ ...id, body: attachMeasurementsInput }), h(orders.attachMeasurements));
  o.post('/:id/pay-balance', authLimiter, validate(id), h(checkout.payBalance));
  router.use('/orders', o);

  /* Bookings (guests allowed) */
  router.get('/appointments/slots', validate({ query: slotsQuery }), h(appts.slots));
  router.post('/appointments', publicFormLimiter, optionalAuth, validate({ body: appointmentInput }), h(appts.create));
  router.get('/appointments/mine', requireAuth, h(appts.mine));
  router.post('/appointments/:id/cancel', requireAuth, validate(id), h(appts.cancelMine));

  /* Reviews */
  router.get('/styles/:slug/reviews', validate({ params: z.object({ slug: z.string().max(120) }), query: paginationQuery }), h(reviews.forStyle));
  router.post('/reviews/upload-signature', requireAuth, uploadLimiter, h(reviews.uploadSignature));
  router.post('/reviews', requireAuth, validate({ body: reviewInput }), h(reviews.create));

  /* Your own style: a customer's design, sewn in one of our fabrics once we've priced it */
  router.post('/style-requests/upload-signature', requireAuth, uploadLimiter, h(styleReq.uploadSignature));
  router.post('/style-requests', requireAuth, publicFormLimiter, validate({ body: styleRequestInput }), h(styleReq.create));
  router.get('/style-requests/mine', requireAuth, h(styleReq.mine));
  router.post('/style-requests/:id/cancel', requireAuth, validate(id), h(styleReq.cancel));

  /* Admin + staff */
  const a = Router();
  a.use(requireAuth, requireRole('admin', 'staff'));
  a.get('/commerce/stats', h(adm.commerceStats));
  a.get('/staff', h(appts.staffList));
  a.get('/orders', validate({ query: adminOrderQuery }), h(adm.listOrders));
  a.get('/orders/board', h(adm.board));
  a.get('/orders/mine', h(adm.myWork));
  a.post('/orders/bulk-status', validate({ body: orderBulkStatusInput }), h(adm.bulkStatus));
  a.get('/orders/:id', validate(id), h(adm.getOrder));
  a.get('/orders/:id/invoice.pdf', validate(id), h(adm.invoice));
  a.patch('/orders/:id', validate({ ...id, body: orderUpdateInput }), h(adm.updateOrder));
  a.post('/orders/:id/status', validate({ ...id, body: orderStatusInput }), h(adm.updateStatus));
  a.post('/orders/:id/notes', validate({ ...id, body: orderNoteInput }), h(adm.addNote));
  a.post('/orders/:id/measurements', validate({ ...id, body: recordMeasurementsInput }), h(adm.recordMeasurements));
  a.post(
    '/orders/:id/items/:itemId/fabric',
    validate({ params: z.object({ id: objectId, itemId: objectId }), body: z.object({ received: z.boolean() }) }),
    h(adm.fabricReceived)
  );
  a.post('/orders/:id/photos/signature', uploadLimiter, validate(id), h(adm.photoSignature));
  a.get('/appointments', validate({ query: appointmentListQuery }), h(appts.adminList));
  a.post('/appointments', validate({ body: appointmentInput }), h(appts.adminCreate));
  a.patch('/appointments/:id', validate({ ...id, body: appointmentUpdate }), h(appts.adminUpdate));
  a.get('/customers', validate({ query: paginationQuery }), h(adm.listCustomers));
  a.get('/customers/:id', validate(id), h(adm.getCustomer));
  a.get('/reviews', validate({ query: adminReviewQuery }), h(reviews.adminList));
  a.get('/style-requests', validate({ query: z.object({ status: z.enum([...STYLE_REQUEST_STATUS.values, 'open', 'all']).default('open') }) }), h(styleReq.adminList));
  a.post('/style-requests/:id/quote', validate({ ...id, body: styleQuoteInput }), h(styleReq.quote));
  a.post('/style-requests/:id/decline', validate({ ...id, body: styleDeclineInput }), h(styleReq.decline));
  a.patch('/reviews/:id', validate({ ...id, body: reviewModerateInput }), h(reviews.moderate));
  a.delete('/reviews/:id', validate(id), h(reviews.remove));

  // The payments ledger is admin only; staff can record a counter payment on an order.
  a.get('/payments', requireRole('admin'), validate({ query: adminPaymentQuery }), h(adm.listPayments));
  a.post('/orders/:id/payments', validate({ ...id, body: manualPaymentInput }), h(adm.recordPayment));

  return { admin: a };
}
