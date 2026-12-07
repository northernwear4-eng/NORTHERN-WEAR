/**
 * Local-disk upload and file serving (used when Cloudinary isn't configured).
 * Mirrors Cloudinary's contract: the browser gets a signed upload token from
 * us, posts the file, and private files are only served through signed URLs.
 */
import path from 'node:path';
import fs from 'node:fs';
import multer from 'multer';
import sharp from 'sharp';
import { localStorage } from '../services/storage/local.js';
import { AppError } from '../utils/AppError.js';
import { ok } from '../utils/respond.js';

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(['jpeg', 'png', 'webp', 'heif']);

export const uploadMiddleware = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } }).single('file');

/** Wraps multer so size errors come back in our error format. */
export const receiveFile = (req, res, next) =>
  uploadMiddleware(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(AppError.badRequest('That photo is over 10 MB. Please choose a smaller one.'));
    next(AppError.badRequest('We could not read that upload.'));
  });

export async function uploadLocal(req, res) {
  const claims = localStorage.readUploadToken(req.body?.token);
  if (!claims) throw AppError.forbidden('This upload link has expired. Please try again.');
  if (!req.file) throw AppError.badRequest('Choose a photo to upload.');
  if (req.file.size > claims.maxBytes) throw AppError.badRequest('That photo is too large.');

  let meta;
  try {
    meta = await sharp(req.file.buffer).metadata();
  } catch {
    meta = null;
  }
  if (!meta || !ALLOWED.has(meta.format)) throw AppError.badRequest('Please upload a JPG, PNG or WebP photo.');

  // Re-encode: normalises orientation, caps size, and strips EXIF (including GPS location).
  let buffer;
  try {
    buffer = await sharp(req.file.buffer).rotate().resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  } catch {
    throw AppError.badRequest(
      meta.format === 'heif' ? "This phone photo format (HEIC) isn't supported here. Please choose a JPG, or take a screenshot of it." : 'We could not read that photo.'
    );
  }
  const out = await sharp(buffer).metadata();
  const saved = await localStorage.saveBuffer(buffer, { key: claims.key, private: claims.isPrivate });
  return ok(res, { publicId: saved.publicId, url: saved.url, width: out.width, height: out.height }, undefined, 201);
}

/** GET /files/<key>.jpg?exp=&sig= : private files through short-lived signed URLs. */
export function serveSigned(req, res, next) {
  const key = decodeURIComponent(req.path.replace(/^\//, '')).replace(/\.jpg$/, '');
  const { exp, sig } = req.query;
  let file;
  try {
    if (!localStorage.verifySignature(key, exp, sig)) throw new Error('bad signature');
    file = localStorage.privatePath(key);
  } catch {
    return next(AppError.forbidden('This link has expired.'));
  }
  if (!fs.existsSync(file)) return next(AppError.notFound('This photo has been deleted.'));
  res.set('Cache-Control', 'private, max-age=3600');
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.type('jpg').sendFile(path.resolve(file));
}
