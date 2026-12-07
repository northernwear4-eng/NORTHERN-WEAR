/**
 * Cloudinary storage. Browsers upload directly with a signed request (our
 * server never handles the bytes). Private assets use type "authenticated"
 * and are only reachable through signed delivery URLs.
 */
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import env from '../../config/env.js';

let configured = false;
const cfg = () => {
  if (!configured) {
    cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true });
    configured = true;
  }
  return cloudinary;
};
const full = (key) => `${env.CLOUDINARY_FOLDER}/${key}`;
const typeFor = (isPrivate) => (isPrivate ? 'authenticated' : 'upload');

export const cloudinaryStorage = {
  kind: 'cloudinary',

  uploadParams({ folder, publicId = crypto.randomUUID(), private: isPrivate = false }) {
    const c = cfg();
    const params = {
      folder: full(folder),
      public_id: publicId,
      timestamp: Math.floor(Date.now() / 1000),
      type: typeFor(isPrivate),
      allowed_formats: 'jpg,jpeg,png,webp,heic',
      overwrite: 'false',
    };
    const signature = c.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET);
    return {
      provider: 'cloudinary',
      uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
      fields: { ...params, api_key: env.CLOUDINARY_API_KEY, signature },
      publicId: `${folder}/${publicId}`,
    };
  },

  async saveBuffer(buffer, { key, private: isPrivate = false }) {
    const c = cfg();
    const res = await new Promise((resolve, reject) => {
      const stream = c.uploader.upload_stream({ public_id: full(key), type: typeFor(isPrivate), overwrite: true, resource_type: 'image' }, (err, out) =>
        err ? reject(err) : resolve(out)
      );
      stream.end(buffer);
    });
    return { publicId: key, url: isPrivate ? this.signedUrl(key) : res.secure_url };
  },

  async saveFromUrl(url, { key, private: isPrivate = false }) {
    const res = await cfg().uploader.upload(url, { public_id: full(key), type: typeFor(isPrivate), overwrite: true, resource_type: 'image' });
    return { publicId: key, url: isPrivate ? this.signedUrl(key) : res.secure_url };
  },

  publicUrl(key) {
    return cfg().url(full(key), { secure: true, type: 'upload' });
  },

  /** Signed delivery URL. Unguessable; Cloudinary's time-limited tokens need a premium plan. */
  signedUrl(key) {
    return cfg().url(full(key), { secure: true, type: 'authenticated', sign_url: true, resource_type: 'image' });
  },

  async exists(key, { private: isPrivate = false } = {}) {
    try {
      await cfg().api.resource(full(key), { type: typeFor(isPrivate) });
      return true;
    } catch {
      return false;
    }
  },

  async readBuffer(key, { private: isPrivate = false } = {}) {
    const url = isPrivate ? this.signedUrl(key) : this.publicUrl(key);
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Could not read ${key}: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },

  async remove(key, { private: isPrivate = false } = {}) {
    await cfg().uploader.destroy(full(key), { type: typeFor(isPrivate), invalidate: true });
  },

  /** Providers fetch the signed URL directly: no bytes pass through us. */
  async providerInput(key, { private: isPrivate = false } = {}) {
    return isPrivate ? this.signedUrl(key) : this.publicUrl(key);
  },

  /* Documents (CVs): private raw files, read back through a short-lived download link. */
  async saveDocument(buffer, { key }) {
    const c = cfg();
    await new Promise((resolve, reject) => {
      const stream = c.uploader.upload_stream({ public_id: `${full(key)}.pdf`, resource_type: 'raw', type: 'authenticated', overwrite: true }, (err, out) =>
        err ? reject(err) : resolve(out)
      );
      stream.end(buffer);
    });
    return { publicId: key };
  },
  async readDocument(key) {
    const url = cfg().utils.private_download_url(`${full(key)}.pdf`, '', { resource_type: 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 300 });
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Could not read ${key}: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  },
  async removeDocument(key) {
    await cfg().uploader.destroy(`${full(key)}.pdf`, { resource_type: 'raw', type: 'authenticated', invalidate: true });
  },

  async removePrefix(prefix, { private: isPrivate = false } = {}) {
    await cfg().api.delete_resources_by_prefix(full(prefix), { type: typeFor(isPrivate) });
  },

  async listOlderThan(prefix, before, { private: isPrivate = false } = {}) {
    const out = [];
    let next_cursor;
    do {
      const res = await cfg().api.resources({ type: typeFor(isPrivate), prefix: full(prefix), max_results: 500, next_cursor });
      for (const r of res.resources) if (new Date(r.created_at) < before) out.push(r.public_id.slice(env.CLOUDINARY_FOLDER.length + 1));
      next_cursor = res.next_cursor;
    } while (next_cursor);
    return out;
  },
};
