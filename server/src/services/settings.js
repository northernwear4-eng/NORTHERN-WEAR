import { Setting } from '../models/index.js';

const cache = new Map();
const TTL = 60_000;

/** Reads an admin-editable setting with a short cache. */
export async function getSetting(key, fallback) {
  const hit = cache.get(key);
  if (hit && hit.at > Date.now() - TTL) return hit.value;
  const doc = await Setting.findOne({ key }).lean();
  const value = doc?.value ?? fallback;
  cache.set(key, { value, at: Date.now() });
  return value;
}

export const clearSettingsCache = () => cache.clear();

/** Saves a setting and drops the cached copy, so the change shows on the next request. */
export async function setSetting(key, value, description) {
  await Setting.updateOne({ key }, { $set: { value, ...(description ? { description } : {}) } }, { upsert: true });
  cache.delete(key);
  return value;
}
