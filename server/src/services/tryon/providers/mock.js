/**
 * MockProvider: used when no AI try-on key (FASHN_API_KEY) is configured.
 *
 * It does not pretend to dress anyone. After a short delay it lays out an
 * honest "style board": the customer's photo beside the garment, with the
 * fabric swatch and style name, in the house style. The whole pipeline
 * (queue → worker → storage → SSE → UI) still runs for real, and the client
 * labels these results as previews (see serializeJob → `preview`).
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

/* House palette (matches the site tokens). */
const IVORY = '#F6F1E8';
const PANEL = '#ECE4D6';
const GREEN = '#1F4D3A';
const GOLD = '#B8955A';
const INK = '#1C1A17';
const MUTED = '#6B6459';
const SERIF = "'Cormorant Garamond', Georgia, 'DejaVu Serif', serif";
const SANS = "'Manrope', 'Segoe UI', Arial, 'DejaVu Sans', sans-serif";

async function toBuffer(input) {
  if (Buffer.isBuffer(input)) return input;
  if (typeof input === 'string' && input.startsWith('data:')) return Buffer.from(input.split(',')[1], 'base64');
  const res = await fetch(input, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const xml = (s) => String(s ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

/** Greedy word wrap by character count: good enough for short style names. */
function wrap(text, perLine, maxLines) {
  const lines = [];
  let line = '';
  for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + word).length > perLine) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s*\S{0,3}$/, '')}…`;
  }
  return lines;
}

/** An image in a rounded panel: `contain` shows all of it, `cover` fills the panel (centred). */
async function panel(buf, w, h, radius, background, fit = 'contain') {
  const fitted = await sharp(buf).rotate().resize(w, h, { fit, position: 'centre', background }).flatten({ background }).png().toBuffer();
  const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${radius}" fill="#fff"/></svg>`);
  return sharp(fitted).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}

/** A plain woven-looking swatch when the garment photo can't be fetched. */
const fallbackGarment = (w, h, hex) =>
  sharp(
    Buffer.from(
      `<svg width="${w}" height="${h}"><defs><pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${hex}"/><path d="M0 5h10M5 0v10" stroke="#000" stroke-opacity="0.07"/></pattern></defs><rect width="${w}" height="${h}" fill="url(#p)"/></svg>`
    )
  )
    .png()
    .toBuffer();

/**
 * 1200 × 1500 board: the customer on the left, the style on the right.
 * Exported for tests and for anyone curious what a preview looks like.
 */
export async function styleBoard({ person, garment, label = {} }) {
  const W = 1200;
  const H = 1500;
  const pad = 48;
  const footH = 112;
  const personW = 700;
  const personH = H - pad * 2 - footH;
  const colX = pad + personW + 32;
  const colW = W - colX - pad;
  const garmentH = Math.round(colW * 1.3);
  const hex = /^#[0-9a-f]{6}$/i.test(label.fabricHex || '') ? label.fabricHex : GOLD;

  // Full-length photos keep the person centred, so filling the panel only trims background.
  const personPanel = await panel(await toBuffer(person), personW, personH, 28, PANEL, 'cover');

  let garmentBuf;
  try {
    if (env.isTest) throw new Error('offline in tests');
    garmentBuf = await toBuffer(garment);
  } catch {
    garmentBuf = await fallbackGarment(colW, garmentH, hex);
  }
  const garmentPanel = await panel(garmentBuf, colW, garmentH, 22, '#FFFFFF');

  const nameLines = wrap(label.styleName || 'Your style', 15, 3);
  const fabricLines = wrap(label.fabricName || '', 24, 2);
  const nameTop = pad + 40 + garmentH + 84;
  const swatchY = nameTop + nameLines.length * 50 + 34;
  const footY = H - footH;

  const overlay = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <!-- Labels over the photo panels -->
  <rect x="${pad + 20}" y="${pad + 20}" width="112" height="36" rx="18" fill="${INK}" fill-opacity="0.62"/>
  <text x="${pad + 76}" y="${pad + 44}" text-anchor="middle" font-family="${SANS}" font-size="15" font-weight="700" letter-spacing="2.4" fill="#fff">YOU</text>
  <text x="${colX}" y="${pad + 22}" font-family="${SANS}" font-size="15" font-weight="700" letter-spacing="3" fill="${GOLD}">THE STYLE</text>

  <!-- Style name and fabric -->
  ${nameLines.map((l, i) => `<text x="${colX}" y="${nameTop + i * 50}" font-family="${SERIF}" font-size="44" fill="${INK}">${xml(l)}</text>`).join('\n  ')}
  ${
    label.fabricName
      ? `<circle cx="${colX + 18}" cy="${swatchY}" r="18" fill="${hex}" stroke="${INK}" stroke-opacity="0.15"/>
  ${fabricLines.map((l, i) => `<text x="${colX + 48}" y="${swatchY + 6 + i * 24}" font-family="${SANS}" font-size="19" fill="${MUTED}">${xml(l)}</text>`).join('\n  ')}`
      : ''
  }
  <text x="${colX}" y="${footY - 70}" font-family="${SANS}" font-size="17" fill="${MUTED}">Cut to your own</text>
  <text x="${colX}" y="${footY - 46}" font-family="${SANS}" font-size="17" fill="${MUTED}">measurements in Kano.</text>

  <!-- Footer -->
  <rect x="0" y="${footY}" width="${W}" height="${footH}" fill="${GREEN}"/>
  <text x="${pad}" y="${footY + 66}" font-family="${SERIF}" font-size="34" letter-spacing="9" fill="#F3EBDD">NORTH WEAR</text>
  <text x="${W - pad}" y="${footY + 63}" text-anchor="end" font-family="${SANS}" font-size="15" font-weight="700" letter-spacing="3" fill="#E6CF9F">STYLE PREVIEW</text>
</svg>`);

  return sharp({ create: { width: W, height: H, channels: 3, background: IVORY } })
    .composite([
      { input: personPanel, top: pad, left: pad },
      { input: garmentPanel, top: pad + 40, left: colX },
      { input: overlay, top: 0, left: 0 },
    ])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}

export const mockProvider = {
  name: 'mock',
  supportsWebhook: false,

  async submit({ person, garment, category, personKey, label }) {
    if (personKey?.includes('fail-pose')) throw new ProviderError(TRYON_ERRORS.NO_PERSON, 'Mock: no person detected');
    if (personKey?.includes('fail-transient') && !failedOnce.has(personKey)) {
      failedOnce.add(personKey);
      throw transient('Mock: temporary failure');
    }
    const id = `mock_${crypto.randomUUID()}`;
    const delay = env.TRYON_MOCK_DELAY_MS ? env.TRYON_MOCK_DELAY_MS + Math.random() * 1500 : 0;
    jobs.set(id, { readyAt: Date.now() + delay, input: { person, garment, category, label } });
    return { providerJobId: id };
  },

  async getStatus(providerJobId) {
    const job = jobs.get(providerJobId);
    if (!job) throw new ProviderError(TRYON_ERRORS.FAILED, 'Mock: unknown job');
    if (Date.now() < job.readyAt) return { status: 'processing' };
    const resultBuffer = await styleBoard(job.input);
    jobs.delete(providerJobId);
    return { status: 'succeeded', resultBuffer };
  },
};
