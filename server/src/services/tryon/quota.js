import { readSetting } from '../siteSettings.js';
import { TryOnJob } from '../../models/index.js';

const LAGOS_OFFSET_MS = 60 * 60 * 1000; // WAT = UTC+1, no daylight saving

/** Start of "today" in Nigeria, and when the next day begins. */
export function dayWindow(now = new Date()) {
  const lagos = new Date(now.getTime() + LAGOS_OFFSET_MS);
  const start = new Date(Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate()) - LAGOS_OFFSET_MS);
  return { start, resetsAt: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

/**
 * Daily try-on allowance. Failed jobs don't count.
 *
 * Guests are tracked by their cookie and, more loosely, by IP: clearing cookies
 * doesn't reset the count, but people sharing a mobile carrier's IP (very common
 * on Nigerian networks) don't use up each other's try-ons. The IP ceiling is
 * `guestPerDay × ipMultiplier`.
 */
export async function getQuota({ user, guestId, ip }) {
  const limits = { guestPerDay: 2, userPerDay: 10, ipMultiplier: 5, ...(await readSetting('tryon.quota')) };
  const { start, resetsAt } = dayWindow();
  const base = { createdAt: { $gte: start }, status: { $ne: 'failed' } };
  const credits = user?.tryOnCredits || 0;

  if (user) {
    const used = await TryOnJob.countDocuments({ ...base, user: user._id });
    return { used, limit: limits.userPerDay, credits, remaining: Math.max(0, limits.userPerDay - used) + credits, resetsAt, isGuest: false };
  }

  const [byCookie, byIp] = await Promise.all([
    guestId ? TryOnJob.countDocuments({ ...base, user: null, guestId }) : 0,
    ip ? TryOnJob.countDocuments({ ...base, user: null, ip }) : 0,
  ]);
  const ipLimit = limits.guestPerDay * limits.ipMultiplier;
  const remaining = byIp >= ipLimit ? 0 : Math.max(0, limits.guestPerDay - byCookie);
  return { used: Math.max(byCookie, limits.guestPerDay - remaining), limit: limits.guestPerDay, credits: 0, remaining, resetsAt, isGuest: true, accountLimit: limits.userPerDay };
}
