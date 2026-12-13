/**
 * Turns a TryOnJob into what the client sees. Image URLs are minted per
 * request (short-lived signed URLs), never stored.
 */
import crypto from 'node:crypto';
import env from '../../config/env.js';
import { storage } from '../storage/index.js';
import { FRIENDLY } from './errors.js';

const HOUR = 60 * 60;
const STREAM_TTL = 2 * HOUR;

const sign = (value) => crypto.createHmac('sha256', env.FILE_SIGNING_SECRET).update(`stream:${value}`).digest('base64url');

/** EventSource can't send an Authorization header, so streams carry a job-scoped token. */
export const streamToken = (jobId) => {
  const exp = Math.floor(Date.now() / 1000) + STREAM_TTL;
  return `${exp}.${sign(`${jobId}:${exp}`)}`;
};
export const verifyStreamToken = (jobId, token = '') => {
  const [exp, sig] = String(token).split('.');
  return Number(exp) > Date.now() / 1000 && sig === sign(`${jobId}:${exp}`);
};

const imageOf = (style) => style?.images?.[0] || null;

export function serializeJob(job) {
  const purged = !!job.purgedAt;
  const style = job.garment?.style && typeof job.garment.style === 'object' && job.garment.style.name ? job.garment.style : null;
  const fabric = job.garment?.fabric && typeof job.garment.fabric === 'object' && job.garment.fabric.name ? job.garment.fabric : null;
  const result = !purged && job.status === 'succeeded' && job.resultImage?.publicId;
  return {
    id: String(job._id),
    status: job.status,
    // No AI provider configured: the result is a side-by-side style board, not a fitted image.
    preview: job.provider === 'mock',
    error: job.error?.code ? { code: job.error.code, message: FRIENDLY[job.error.code] || FRIENDLY.FAILED } : null,
    personImageUrl: !purged && job.personImage?.publicId ? storage.signedUrl(job.personImage.publicId, { expiresIn: 6 * HOUR }) : null,
    personImageId: !purged ? job.personImage?.publicId : null,
    resultImageUrl: result ? storage.signedUrl(job.resultImage.publicId, { expiresIn: 6 * HOUR }) : null,
    // A longer-lived link for "copy link" sharing.
    shareUrl: result ? storage.signedUrl(job.resultImage.publicId, { expiresIn: 7 * 24 * HOUR }) : null,
    style: style
      ? { id: String(style._id), name: style.name, slug: style.slug, category: style.category, basePrice: style.basePrice, image: imageOf(style) }
      : { id: String(job.garment?.style) },
    fabric: fabric ? { id: String(fabric._id), name: fabric.name, slug: fabric.slug, hex: fabric.hex, pattern: fabric.pattern, swatch: fabric.swatch?.url || null } : null,
    usedClosestFabric: !!job.garment?.usedClosestFabric,
    selections: job.selections || {},
    rating: job.rating ?? null,
    savedToGallery: job.savedToGallery,
    convertedToCart: job.convertedToCart,
    durationMs: job.durationMs ?? null,
    purged,
    createdAt: job.createdAt,
    expiresAt: job.expiresAt,
  };
}

export const JOB_POPULATE = [
  { path: 'garment.style', select: 'name slug category basePrice images' },
  { path: 'garment.fabric', select: 'name slug hex pattern swatch' },
];
