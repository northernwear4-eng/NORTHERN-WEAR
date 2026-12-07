/**
 * Runs one try-on job end to end:
 *   queued → processing → submit → poll (2 s, up to 90 s) → copy result into
 *   our storage (provider URLs expire) → succeeded | failed → SSE → email if
 *   nobody is watching.
 * Transient provider errors and timeouts get one retry with jitter.
 */
import { TRYON_ERRORS } from '@northwear/shared/constants';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Fabric, Style, TryOnJob, User } from '../../models/index.js';
import { storage, localStorage, isLocalUrl } from '../storage/index.js';
import { emitJobUpdate, hasWatchers } from '../events.js';
import { sendEmail } from '../email/mailer.js';
import { activeProvider, providerByName } from './providers/index.js';
import { ProviderError } from './errors.js';

export const POLL_MS = 2000;
export const MAX_WAIT_MS = 90_000;

/* Webhooks wake a sleeping poll loop early instead of waiting for the next tick. */
const wakers = new Map();
export function nudge(providerJobId) {
  const wake = wakers.get(providerJobId);
  if (wake) wake();
  return !!wake;
}
const nap = (providerJobId, ms) =>
  new Promise((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      wakers.delete(providerJobId);
      resolve();
    }
    wakers.set(providerJobId, done);
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const resultKey = (job) => {
  // Results live next to the photo they came from: tryon/<owner>/results/<jobId>
  const owner = job.personImage.publicId.split('/')[1];
  return `tryon/${owner}/results/${job._id}`;
};

/** Local garment files aren't reachable from outside, so send their bytes. */
async function garmentInput(url) {
  if (!isLocalUrl(url)) return url;
  const key = url.replace(/^\/api\/v1\/media\//, '').replace(/\.jpg(\?.*)?$/, '');
  return localStorage.providerInput(key, { private: false });
}

async function garmentLabel(garment) {
  const [style, fabric] = await Promise.all([
    Style.findById(garment.style, 'name').lean(),
    garment.fabric ? Fabric.findById(garment.fabric, 'name hex').lean() : null,
  ]);
  return { styleName: style?.name, fabricName: fabric?.name, fabricHex: fabric?.hex };
}

async function attempt(provider, job, inputs) {
  const { providerJobId } = await provider.submit(inputs);
  await TryOnJob.updateOne({ _id: job._id }, { providerJobId });
  const deadline = Date.now() + MAX_WAIT_MS;
  for (;;) {
    const status = await provider.getStatus(providerJobId);
    if (status.status === 'succeeded') return status;
    if (Date.now() >= deadline) throw new ProviderError(TRYON_ERRORS.TIMEOUT, `No result after ${MAX_WAIT_MS / 1000}s`, { retryable: true });
    await nap(providerJobId, POLL_MS);
  }
}

async function notifyIfAway(job) {
  if (hasWatchers(String(job._id)) || !job.user) return;
  const user = await User.findById(job.user).select('name email').lean();
  if (!user?.email) return;
  const populated = await TryOnJob.findById(job._id).populate('garment.style', 'name').lean();
  await sendEmail(user.email, 'tryOnReady', {
    name: user.name,
    styleName: populated?.garment?.style?.name || 'your look',
    url: `${env.CLIENT_URL}/account/try-ons?job=${job._id}`,
  });
  await TryOnJob.updateOne({ _id: job._id }, { notifiedAt: new Date() });
}

export async function runTryOnJob(jobId) {
  // Atomic claim: a job runs once even if it is queued twice.
  const job = await TryOnJob.findOneAndUpdate(
    { _id: jobId, status: 'queued', purgedAt: null },
    { $set: { status: 'processing', startedAt: new Date() } },
    { new: true }
  );
  if (!job) return;
  emitJobUpdate(String(job._id), { status: 'processing' });

  const provider = providerByName(job.provider) || activeProvider();
  const started = Date.now();
  let lastError;

  try {
    const inputs = {
      person: await storage.providerInput(job.personImage.publicId, { private: true }),
      personKey: job.personImage.publicId,
      garment: await garmentInput(job.garment.garmentImageUrl),
      category: job.garment.category,
      // Names for the preview board (an AI provider ignores them).
      label: await garmentLabel(job.garment),
    };

    let outcome;
    for (let n = 1; n <= 2 && !outcome; n++) {
      await TryOnJob.updateOne({ _id: job._id }, { $inc: { attempts: 1 } });
      try {
        outcome = await attempt(provider, job, inputs);
      } catch (err) {
        lastError = err;
        const retryable = err instanceof ProviderError ? err.retryable : true;
        if (!retryable || n === 2) throw err;
        logger.warn({ jobId: String(job._id), err: err.message }, 'Try-on attempt failed, retrying once');
        await sleep(env.isTest ? 10 : 1000 + Math.random() * 2000);
      }
    }

    // Never hot-link provider output: copy it into our private storage.
    const key = resultKey(job);
    const saved = outcome.resultBuffer
      ? await storage.saveBuffer(outcome.resultBuffer, { key, private: true })
      : await storage.saveFromUrl(outcome.resultUrl, { key, private: true });

    // Only finalize if the job wasn't deleted while it was running.
    const done = await TryOnJob.findOneAndUpdate(
      { _id: job._id, status: 'processing', purgedAt: null },
      { $set: { status: 'succeeded', resultImage: { publicId: saved.publicId }, durationMs: Date.now() - started, error: null } },
      { new: true }
    );
    if (!done) {
      await storage.remove(key, { private: true }).catch(() => {});
      return;
    }
    emitJobUpdate(String(job._id), { status: 'succeeded' });
    await notifyIfAway(done).catch((err) => logger.error({ err }, 'Try-on ready email failed'));
  } catch (err) {
    lastError = err;
    const code = err instanceof ProviderError ? err.code : TRYON_ERRORS.FAILED;
    logger[code === TRYON_ERRORS.NO_PERSON || code === TRYON_ERRORS.MODERATION ? 'info' : 'error'](
      { jobId: String(job._id), code, err: err.message },
      'Try-on failed'
    );
    await TryOnJob.updateOne(
      { _id: job._id, status: 'processing' },
      { $set: { status: 'failed', error: { code, message: String(lastError?.message || code).slice(0, 300) }, durationMs: Date.now() - started } }
    );
    emitJobUpdate(String(job._id), { status: 'failed' });
  }
}
