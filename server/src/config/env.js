import 'dotenv/config';
import crypto from 'node:crypto';
import { z } from 'zod';

const isProd = process.env.NODE_ENV === 'production';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(5000),
  MONGO_URI: z.string().default('memory'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().optional(),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? isProd : v === 'true')),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().default('North Wear <hello@northwear.ng>'),
  LOG_LEVEL: z.string().optional(),
  // Storage: Cloudinary when configured, otherwise local disk (development)
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CLOUDINARY_FOLDER: z.string().default('northwear'),
  UPLOAD_DIR: z.string().optional(),
  FILE_SIGNING_SECRET: z.string().optional(),
  // Public URL of this API, used for provider webhooks (optional; we poll without it)
  PUBLIC_API_URL: z.string().url().optional(),
  // AI try-on
  TRYON_PROVIDER: z.enum(['mock', 'fashn']).optional(),
  FASHN_API_KEY: z.string().optional(),
  FASHN_MODEL: z.enum(['tryon-v1.6', 'tryon-max']).default('tryon-v1.6'),
  FASHN_MODE: z.string().default('balanced'),
  TRYON_MOCK_DELAY_MS: z.coerce.number().int().min(0).optional(),
  TRYON_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  JOBS_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  // Payments: Paystack when a secret key is set, otherwise the mock provider (development only)
  PAYMENT_PROVIDER: z.enum(['mock', 'paystack']).optional(),
  PAYSTACK_SECRET_KEY: z.string().optional(),
  PAYSTACK_PUBLIC_KEY: z.string().optional(),
  PAYMENT_MOCK_SECRET: z.string().optional(),
  SEED_ADMIN_EMAIL: z.string().email().default('admin@northwear.test'),
  SEED_ADMIN_PASSWORD: z.string().min(8).default('NorthWear2026'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;

// Secrets: required in production; in development we generate a per-process
// secret so `npm run dev` works out of the box (sessions reset on restart).
if (!env.JWT_ACCESS_SECRET || env.JWT_ACCESS_SECRET.length < 32) {
  if (isProd) {
    console.error('JWT_ACCESS_SECRET must be set (32+ characters) in production.');
    process.exit(1);
  }
  env.JWT_ACCESS_SECRET = env.JWT_ACCESS_SECRET || crypto.randomBytes(48).toString('base64url');
}

if (isProd && env.MONGO_URI === 'memory') {
  console.error('MONGO_URI=memory is for development only. Set a real MongoDB connection string.');
  process.exit(1);
}

env.isProd = isProd;
// Tests never touch real services, even when .env holds real credentials:
// files go to local disk, email to the in-memory outbox, payments and try-on to mocks.
if (env.NODE_ENV === 'test') {
  for (const k of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'PAYSTACK_SECRET_KEY', 'PAYSTACK_PUBLIC_KEY', 'FASHN_API_KEY', 'PAYMENT_PROVIDER', 'TRYON_PROVIDER']) delete env[k];
}
env.cloudinaryEnabled = !!(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);
env.tryOnProvider = env.TRYON_PROVIDER || (env.FASHN_API_KEY ? 'fashn' : 'mock');
env.FILE_SIGNING_SECRET = env.FILE_SIGNING_SECRET || crypto.createHash('sha256').update(`files:${env.JWT_ACCESS_SECRET}`).digest('hex');
if (isProd && env.tryOnProvider === 'mock') {
  console.warn('⚠️  FASHN_API_KEY is not set: the Try-On Studio shows a side-by-side style board instead of an AI fitting. Add the key to switch AI try-on on.');
}
if (env.TRYON_MOCK_DELAY_MS === undefined) env.TRYON_MOCK_DELAY_MS = env.NODE_ENV === 'test' ? 0 : 4500;
if (isProd && !env.cloudinaryEnabled) console.warn('⚠️  Cloudinary is not configured: uploads go to local disk, which is lost on most hosts when they redeploy.');
env.isTest = env.NODE_ENV === 'test';
env.paymentProvider = env.PAYMENT_PROVIDER || (env.PAYSTACK_SECRET_KEY ? 'paystack' : 'mock');
if (env.paymentProvider === 'paystack' && !(env.PAYSTACK_SECRET_KEY && env.PAYSTACK_PUBLIC_KEY)) {
  console.error('PAYMENT_PROVIDER=paystack needs PAYSTACK_SECRET_KEY and PAYSTACK_PUBLIC_KEY.');
  process.exit(1);
}
if (isProd && env.paymentProvider === 'mock') {
  console.error('The mock payment provider is for development only. Set PAYSTACK_SECRET_KEY and PAYSTACK_PUBLIC_KEY.');
  process.exit(1);
}
env.PAYMENT_MOCK_SECRET = env.PAYMENT_MOCK_SECRET || crypto.createHash('sha256').update(`mockpay:${env.JWT_ACCESS_SECRET}`).digest('hex');
/* ── Where the site and this API live, and how they talk ── */

/** "https://site.com/" or "https://site.com/path" → "https://site.com" (null when it isn't a URL). */
const originOf = (url) => {
  try {
    return new URL(String(url).trim()).origin;
  } catch {
    return null;
  }
};
// No trailing slash, so emailed links never come out as "https://site.com//verify/…".
env.CLIENT_URL = env.CLIENT_URL.replace(/\/+$/, '');
const clientOrigin = originOf(env.CLIENT_URL);

// The site's own address is always allowed, so a CORS_ORIGINS typo (a trailing slash, a missing entry)
// can't cut the site off from its API.
env.corsOrigins = [...new Set([...env.CORS_ORIGINS.split(',').map(originOf), clientOrigin].filter(Boolean))];

// This API's public address: PUBLIC_API_URL, or the one Render gives every web service.
env.apiOrigin = originOf(env.PUBLIC_API_URL || process.env.RENDER_EXTERNAL_URL || '');

// Site and API on different hosts (two *.onrender.com services, say). Browsers then treat calls
// between them as cross-site: the sign-in cookie must be SameSite=None; Secure to be sent at all,
// and pictures the API serves must be allowed onto the site's pages.
// Production only: in development the site reaches the API through Vite's proxy, on one origin.
env.crossSite = !!(isProd && env.apiOrigin && clientOrigin && new URL(env.apiOrigin).hostname !== new URL(clientOrigin).hostname);
if (env.crossSite && env.COOKIE_SAMESITE !== 'none') {
  console.warn(`Site (${clientOrigin}) and API (${env.apiOrigin}) are on different hosts: using SameSite=None cookies so sign-in works.`);
  env.COOKIE_SAMESITE = 'none';
}
// Browsers drop SameSite=None cookies that aren't Secure.
if (env.COOKIE_SAMESITE === 'none') env.COOKIE_SECURE = true;

export default env;
