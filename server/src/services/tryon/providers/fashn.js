/**
 * FASHN AI virtual try-on (https://docs.fashn.ai).
 *   POST /v1/run { model_name, inputs }   → { id, error }
 *   GET  /v1/status/{id}                  → { status: starting|in_queue|processing|completed|failed, output[], error }
 * Output URLs expire after 3 days, so the worker copies results into our storage.
 * Webhooks are unsigned, so we never trust a webhook body: we re-fetch the status.
 */
import { TRYON_ERRORS } from '@northwear/shared/constants';
import env from '../../../config/env.js';
import { ProviderError, transient } from '../errors.js';

const BASE = 'https://api.fashn.ai/v1';
const CATEGORY = { upper: 'tops', lower: 'bottoms', full: 'one-pieces' };

/** Unsplash/Cloudinary garment URLs: ask for a sensible size instead of the original. */
const sized = (url) => {
  if (url.startsWith('https://images.unsplash.com/')) {
    const u = new URL(url);
    u.searchParams.set('w', '1200');
    u.searchParams.set('q', '85');
    u.searchParams.set('fm', 'jpg');
    return u.toString();
  }
  return url;
};

function mapRuntimeError(err) {
  const name = err?.name || 'Error';
  const message = err?.message || name;
  switch (name) {
    case 'PoseError':
      return new ProviderError(TRYON_ERRORS.NO_PERSON, message, { raw: err });
    case 'ImageLoadError':
    case 'InputValidationError':
      return new ProviderError(TRYON_ERRORS.BAD_IMAGE, message, { raw: err });
    case 'ContentModerationError':
      return new ProviderError(TRYON_ERRORS.MODERATION, message, { raw: err });
    case 'ThirdPartyError':
    case 'UnavailableError':
    case 'PipelineError':
      return transient(message, err);
    default:
      return new ProviderError(TRYON_ERRORS.FAILED, message, { raw: err });
  }
}

async function call(path, init = {}) {
  if (!env.FASHN_API_KEY) throw new ProviderError(TRYON_ERRORS.PROVIDER_UNAVAILABLE, 'FASHN_API_KEY is not set');
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${env.FASHN_API_KEY}`, 'Content-Type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    throw transient(`FASHN unreachable: ${e.message}`);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const name = body?.error || `HTTP ${res.status}`;
    if (res.status === 429 && name === 'OutOfCredits') throw new ProviderError(TRYON_ERRORS.PROVIDER_UNAVAILABLE, 'FASHN account is out of credits', { raw: body });
    if (res.status === 401) throw new ProviderError(TRYON_ERRORS.PROVIDER_UNAVAILABLE, 'FASHN rejected the API key', { raw: body });
    if (res.status === 429 || res.status >= 500) throw transient(`FASHN ${name}`, body);
    if (res.status === 400) throw new ProviderError(TRYON_ERRORS.BAD_IMAGE, body?.message || name, { raw: body });
    throw new ProviderError(TRYON_ERRORS.FAILED, body?.message || name, { raw: body });
  }
  return body;
}

export const fashnProvider = {
  name: 'fashn',
  supportsWebhook: true,

  async submit({ person, garment, category }) {
    const isMax = env.FASHN_MODEL === 'tryon-max';
    const inputs = isMax
      ? { model_image: person, product_image: sized(garment), output_format: 'jpeg', generation_mode: env.FASHN_MODE === 'quality' ? 'quality' : env.FASHN_MODE === 'performance' ? 'fast' : 'balanced' }
      : {
          model_image: person,
          garment_image: sized(garment),
          category: CATEGORY[category] || 'auto',
          garment_photo_type: 'auto',
          mode: ['performance', 'balanced', 'quality'].includes(env.FASHN_MODE) ? env.FASHN_MODE : 'balanced',
          moderation_level: 'permissive',
          output_format: 'jpeg',
        };
    const qs = env.PUBLIC_API_URL ? `?webhook_url=${encodeURIComponent(`${env.PUBLIC_API_URL}/api/v1/tryon/webhook/fashn`)}` : '';
    const body = await call(`/run${qs}`, { method: 'POST', body: JSON.stringify({ model_name: env.FASHN_MODEL, inputs }) });
    if (!body.id) throw mapRuntimeError(body.error || { message: 'No prediction id returned' });
    return { providerJobId: body.id };
  },

  async getStatus(providerJobId) {
    const body = await call(`/status/${encodeURIComponent(providerJobId)}`);
    if (body.status === 'completed') {
      const resultUrl = Array.isArray(body.output) ? body.output[0] : null;
      if (!resultUrl) throw new ProviderError(TRYON_ERRORS.FAILED, 'Completed without an output image');
      return { status: 'succeeded', resultUrl };
    }
    if (body.status === 'failed') throw mapRuntimeError(body.error);
    return { status: 'processing' };
  },

  /** Webhook bodies are unsigned: only take the prediction id from them. */
  parseWebhook(req) {
    const id = req.body?.id;
    return typeof id === 'string' && id.length < 200 ? { providerJobId: id } : null;
  },
};
