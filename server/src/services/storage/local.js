/**
 * Local-disk storage for development (and tests). Mirrors what Cloudinary
 * gives us: public files under /api/v1/media, private files only through
 * short-lived HMAC-signed URLs under /api/v1/files.
 */
import fs from 'node:fs/promises';
import fss from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import env from '../../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOAD_ROOT = path.resolve(env.UPLOAD_DIR || path.join(__dirname, '../../../.data/uploads'));
const PUBLIC_DIR = path.join(UPLOAD_ROOT, 'public');
const PRIVATE_DIR = path.join(UPLOAD_ROOT, 'private');

const hmac = (value) => crypto.createHmac('sha256', env.FILE_SIGNING_SECRET).update(value).digest('base64url');
const safeKey = (key) => {
  if (!/^[\w\-/.]+$/.test(key) || key.includes('..')) throw new Error('Invalid storage key');
  return key;
};
const fileFor = (key, isPrivate) => path.join(isPrivate ? PRIVATE_DIR : PUBLIC_DIR, `${safeKey(key)}.jpg`);

export const localStorage = {
  kind: 'local',

  /** A signed, single-purpose upload token the browser sends with its file. */
  uploadParams({ folder, publicId = crypto.randomUUID(), private: isPrivate = false, maxBytes = 10 * 1024 * 1024 }) {
    const key = `${folder}/${publicId}`;
    const payload = Buffer.from(JSON.stringify({ key, p: isPrivate ? 1 : 0, m: maxBytes, e: Date.now() + 15 * 60 * 1000 })).toString('base64url');
    return { provider: 'local', uploadUrl: '/api/v1/uploads/local', fields: { token: `${payload}.${hmac(payload)}` }, publicId: key };
  },

  /** Verifies an upload token and returns its claims, or null. */
  readUploadToken(token = '') {
    const [payload, sig] = String(token).split('.');
    if (!payload || !sig || hmac(payload) !== sig) return null;
    try {
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
      return claims.e > Date.now() ? { key: claims.key, isPrivate: !!claims.p, maxBytes: claims.m } : null;
    } catch {
      return null;
    }
  },

  async saveBuffer(buffer, { key, private: isPrivate = false }) {
    const file = fileFor(key, isPrivate);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, buffer);
    return { publicId: key, url: isPrivate ? this.signedUrl(key) : this.publicUrl(key) };
  },

  async saveFromUrl(url, opts) {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Could not download ${url}: ${res.status}`);
    return this.saveBuffer(Buffer.from(await res.arrayBuffer()), opts);
  },

  publicUrl(key) {
    return `/api/v1/media/${safeKey(key)}.jpg`;
  },

  signedUrl(key, { expiresIn = 60 * 60 } = {}) {
    const exp = Math.floor(Date.now() / 1000) + expiresIn;
    return `/api/v1/files/${safeKey(key)}.jpg?exp=${exp}&sig=${hmac(`${key}:${exp}`)}`;
  },

  verifySignature(key, exp, sig) {
    return Number(exp) > Date.now() / 1000 && typeof sig === 'string' && hmac(`${key}:${exp}`) === sig;
  },

  privatePath(key) {
    return fileFor(key, true);
  },
  publicPath(key) {
    return fileFor(key, false);
  },

  async exists(key, { private: isPrivate = false } = {}) {
    return fss.existsSync(fileFor(key, isPrivate));
  },

  async readBuffer(key, { private: isPrivate = false } = {}) {
    return fs.readFile(fileFor(key, isPrivate));
  },

  async remove(key, { private: isPrivate = false } = {}) {
    await fs.rm(fileFor(key, isPrivate), { force: true });
  },

  /** Local files are not reachable by outside services, so providers get a data URI. */
  async providerInput(key, { private: isPrivate = false } = {}) {
    const buf = await this.readBuffer(key, { private: isPrivate });
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  },

  /** Deletes every file under a folder ("Delete all my try-on photos"). */
  async removePrefix(prefix, { private: isPrivate = false } = {}) {
    await fs.rm(path.join(isPrivate ? PRIVATE_DIR : PUBLIC_DIR, safeKey(prefix)), { recursive: true, force: true });
  },

  /** Keys under a folder last written before a date (used by the cleanup job). */
  async listOlderThan(prefix, before, { private: isPrivate = false } = {}) {
    const root = isPrivate ? PRIVATE_DIR : PUBLIC_DIR;
    const out = [];
    const walk = async (dir) => {
      let entries = [];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) await walk(full);
        else if (e.name.endsWith('.jpg') && (await fs.stat(full)).mtime < before) {
          out.push(path.relative(root, full).split(path.sep).join('/').replace(/\.jpg$/, ''));
        }
      }
    };
    await walk(path.join(root, safeKey(prefix)));
    return out;
  },

  /* Documents (CVs): private PDFs that only ever pass through the API. */
  async saveDocument(buffer, { key }) {
    const file = path.join(PRIVATE_DIR, `${safeKey(key)}.pdf`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, buffer);
    return { publicId: key };
  },
  async readDocument(key) {
    return fs.readFile(path.join(PRIVATE_DIR, `${safeKey(key)}.pdf`));
  },
  async removeDocument(key) {
    await fs.rm(path.join(PRIVATE_DIR, `${safeKey(key)}.pdf`), { force: true });
  },

  publicDir: PUBLIC_DIR,
};
