/**
 * Privacy housekeeping for try-on photos.
 *   - Jobs past expiresAt: photos and results deleted, record kept image-free for analytics.
 *   - Saved "my photo" past the retention window: deleted.
 *   - Uploads that never became a job (older than a day): deleted.
 *   - "Delete all my try-on photos": everything for one owner, immediately.
 */
import logger from '../../config/logger.js';
import { TryOnJob, User } from '../../models/index.js';
import { storage } from '../storage/index.js';
import { getSetting } from '../settings.js';
import env from '../../config/env.js';

const DAY = 24 * 60 * 60 * 1000;
const purge = (extra = {}) => ({
  $set: { purgedAt: new Date(), savedToGallery: false, ...extra },
  $unset: { 'personImage.publicId': 1, 'resultImage.publicId': 1 },
});

const removeQuietly = (key) =>
  key ? storage.remove(key, { private: true }).catch((err) => logger.warn({ err: err.message, key }, 'Could not delete try-on file')) : null;

/** Keys still needed by some live job or saved photo. */
async function keysInUse() {
  const [jobs, users] = await Promise.all([
    TryOnJob.find({ purgedAt: null }, 'personImage.publicId resultImage.publicId').lean(),
    User.find({ 'tryOnPhoto.publicId': { $exists: true, $ne: null } }, 'tryOnPhoto.publicId').lean(),
  ]);
  const keys = new Set();
  jobs.forEach((j) => [j.personImage?.publicId, j.resultImage?.publicId].forEach((k) => k && keys.add(k)));
  users.forEach((u) => keys.add(u.tryOnPhoto.publicId));
  return keys;
}

export async function retentionDays() {
  return Number(await getSetting('tryon.retentionDays', env.TRYON_RETENTION_DAYS)) || env.TRYON_RETENTION_DAYS;
}

export async function cleanupExpired(now = new Date()) {
  const days = await retentionDays();
  let purgedJobs = 0;
  let deletedFiles = 0;

  // 1. Expired jobs
  const expired = await TryOnJob.find({ expiresAt: { $lte: now }, purgedAt: null }, 'personImage resultImage').lean();
  if (expired.length) {
    await TryOnJob.updateMany({ _id: { $in: expired.map((j) => j._id) } }, purge());
    purgedJobs = expired.length;
  }

  // 2. Saved photos past retention
  await User.updateMany({ 'tryOnPhoto.uploadedAt': { $lte: new Date(now - days * DAY) } }, { $unset: { tryOnPhoto: 1 } });

  // 3. Delete files nobody references any more (covers 1, 2 and abandoned uploads)
  const inUse = await keysInUse();
  const candidates = new Set();
  expired.forEach((j) => [j.personImage?.publicId, j.resultImage?.publicId].forEach((k) => k && candidates.add(k)));
  for (const key of await storage.listOlderThan('tryon', new Date(now - DAY), { private: true })) candidates.add(key);
  for (const key of candidates) {
    if (inUse.has(key)) continue;
    await removeQuietly(key);
    deletedFiles++;
  }

  if (purgedJobs || deletedFiles) logger.info({ purgedJobs, deletedFiles }, 'Try-on cleanup finished');
  return { purgedJobs, deletedFiles };
}

/** Deletes one job's photos (when the owner removes it from their gallery). */
export async function purgeJob(job) {
  await TryOnJob.updateOne({ _id: job._id }, purge());
  const inUse = await keysInUse();
  for (const key of [job.personImage?.publicId, job.resultImage?.publicId]) if (key && !inUse.has(key)) await removeQuietly(key);
}

/** "Delete all my try-on photos": every job, the saved photo and the owner's folders. */
export async function purgeOwner({ user, guestId }) {
  const filter = user ? { $or: [{ user: user._id }, ...(guestId ? [{ user: null, guestId }] : [])] } : { user: null, guestId };
  const jobs = await TryOnJob.find({ ...filter, purgedAt: null }, 'personImage resultImage').lean();
  await TryOnJob.updateMany({ ...filter, purgedAt: null }, purge());
  if (user) await User.updateOne({ _id: user._id }, { $unset: { tryOnPhoto: 1 }, $set: { 'consent.tryOnPhotos': false } });

  const prefixes = [user && `tryon/u_${user._id}`, guestId && `tryon/g_${guestId}`].filter(Boolean);
  for (const p of prefixes) await storage.removePrefix(p, { private: true }).catch((err) => logger.warn({ err: err.message }, 'Prefix delete failed'));
  // Photos claimed from an earlier guest session can live under another folder.
  for (const j of jobs) for (const key of [j.personImage?.publicId, j.resultImage?.publicId]) if (key && !prefixes.some((p) => key.startsWith(`${p}/`))) await removeQuietly(key);
  return { deletedJobs: jobs.length };
}
