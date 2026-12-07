import { NewsletterSubscriber } from '../models/index.js';
import { ok } from '../utils/respond.js';

/** Idempotent: subscribing twice (or re-subscribing) is a quiet success. */
export async function subscribe(req, res) {
  const { email, source } = req.body;
  await NewsletterSubscriber.findOneAndUpdate(
    { email },
    { $set: { unsubscribedAt: null }, $setOnInsert: { email, source } },
    { upsert: true }
  );
  return ok(res, { subscribed: true });
}
