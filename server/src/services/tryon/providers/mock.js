/**
 * MockProvider: no API key needed. After a short delay it composites the
 * garment photo onto the person photo with a "preview" label, so the whole
 * pipeline (queue → worker → storage → SSE → UI) can be exercised for real.
 *
 * Test hooks: a person image key containing "fail-pose" fails with NO_PERSON,
 * "fail-transient" fails once with a retryable error.
 */
import crypto from 'node:crypto';
import sharp from 'sharp';
import { TRYON_ERRORS } from '@northwear/shared/constants';
import env from '../../../config/env.js';
import { ProviderError, transient } from '../errors.js';

const jobs = new Map();
const failedOnce = new Set();

async function toBuffer(input) {
  if (Buffer.isBuffer(input)) return input;
  if (typeof input === 'string' && input.startsWith('data:')) return Buffer.from(input.split(',')[1], 'base64');
  const res = await fetch(input, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function composite({ person, garment, category }) {
  const base = sharp(await toBuffer(person)).rotate();
  const meta = await base.metadata();
  const W = Math.min(meta.width || 900, 1200);
  const H = Math.round((W / (meta.width || 900)) * (meta.height || 1350));
  const personBuf = await base.resize(W, H).jpeg().toBuffer();

  // Garment panel: real garment photo when reachable, a woven swatch otherwise.
  const gw = Math.round(W * 0.5);
  const gh = Math.round(H * (category === 'lower' ? 0.42 : category === 'upper' ? 0.36 : 0.62));
  let garmentBuf;
  try {
    if (env.isTest) throw new Error('offline in tests');
    garmentBuf = await sharp(await toBuffer(garment)).resize(gw, gh, { fit: 'cover' }).toBuffer();
  } catch {
    garmentBuf = await sharp({ create: { width: gw, height: gh, channels: 3, background: '#B8955A' } }).png().toBuffer();
  }
  const mask = Buffer.from(`<svg width="${gw}" height="${gh}"><rect width="${gw}" height="${gh}" rx="${Math.round(gw * 0.12)}" fill="#fff" fill-opacity="0.82"/></svg>`);
  const rounded = await sharp(garmentBuf).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const top = Math.round(H * (category === 'lower' ? 0.5 : 0.2));
  const label = Buffer.from(
    `<svg width="${W}" height="56"><rect width="${W}" height="56" fill="#1F4D3A" fill-opacity="0.88"/><text x="50%" y="36" text-anchor="middle" font-family="Georgia, serif" font-size="22" letter-spacing="4" fill="#E6CF9F">NORTH WEAR · PREVIEW (MOCK TRY-ON)</text></svg>`
  );
  return sharp(personBuf)
    .composite([
      { input: rounded, top, left: Math.round((W - gw) / 2) },
      { input: label, top: H - 56, left: 0 },
    ])
    .jpeg({ quality: 86 })
    .toBuffer();
}

export const mockProvider = {
  name: 'mock',
  supportsWebhook: false,

  async submit({ person, garment, category, personKey }) {
    if (personKey?.includes('fail-pose')) throw new ProviderError(TRYON_ERRORS.NO_PERSON, 'Mock: no person detected');
    if (personKey?.includes('fail-transient') && !failedOnce.has(personKey)) {
      failedOnce.add(personKey);
      throw transient('Mock: temporary failure');
    }
    const id = `mock_${crypto.randomUUID()}`;
    const delay = env.TRYON_MOCK_DELAY_MS ? env.TRYON_MOCK_DELAY_MS + Math.random() * 1500 : 0;
    jobs.set(id, { readyAt: Date.now() + delay, input: { person, garment, category } });
    return { providerJobId: id };
  },

  async getStatus(providerJobId) {
    const job = jobs.get(providerJobId);
    if (!job) throw new ProviderError(TRYON_ERRORS.FAILED, 'Mock: unknown job');
    if (Date.now() < job.readyAt) return { status: 'processing' };
    const resultBuffer = await composite(job.input);
    jobs.delete(providerJobId);
    return { status: 'succeeded', resultBuffer };
  },
};
