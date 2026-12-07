import { EventEmitter } from 'node:events';

/**
 * In-process event bus for real-time updates (SSE). Each SSE stream also polls
 * the database as a fallback, so updates still arrive when the worker runs in
 * another process.
 */
const bus = new EventEmitter();
bus.setMaxListeners(0);

export const emitJobUpdate = (jobId, payload) => bus.emit(`tryon:${jobId}`, payload);
export const onJobUpdate = (jobId, fn) => {
  bus.on(`tryon:${jobId}`, fn);
  return () => bus.off(`tryon:${jobId}`, fn);
};
/** Is anyone watching this job right now? (If not, we notify by email.) */
export const hasWatchers = (jobId) => bus.listenerCount(`tryon:${jobId}`) > 0;

/* Orders: the tracking page listens, Kanban moves and payments emit. */
export const emitOrderUpdate = (orderId, payload = {}) => bus.emit(`order:${orderId}`, payload);
export const onOrderUpdate = (orderId, fn) => {
  bus.on(`order:${orderId}`, fn);
  return () => bus.off(`order:${orderId}`, fn);
};

/* Payments: the confirmation page waits on these. */
export const emitPaymentUpdate = (ref, payload = {}) => bus.emit(`payment:${ref}`, payload);
export const onPaymentUpdate = (ref, fn) => {
  bus.on(`payment:${ref}`, fn);
  return () => bus.off(`payment:${ref}`, fn);
};
