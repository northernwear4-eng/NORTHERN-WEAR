/**
 * Starts a throwaway API for the end-to-end tests:
 *   - a fresh in-memory MongoDB, seeded with the demo data
 *   - server/.env is never read (DOTENV_CONFIG_PATH points at e2e/e2e.env),
 *     and external credentials are removed from the environment, so no real
 *     database, email, payment, upload or try-on service is touched.
 * Playwright starts and stops this through playwright.config.js.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = path.join(root, 'server');
const API_PORT = process.env.E2E_API_PORT || '5190';
const WEB_PORT = process.env.E2E_WEB_PORT || '5191';

const mongo = await MongoMemoryServer.create();
const uploads = fs.mkdtempSync(path.join(os.tmpdir(), 'northwear-e2e-'));

const env = {
  ...process.env,
  DOTENV_CONFIG_PATH: path.join(root, 'e2e', 'e2e.env'),
  MONGO_URI: mongo.getUri('northwear-e2e'),
  PORT: API_PORT,
  CLIENT_URL: `http://localhost:${WEB_PORT}`,
  CORS_ORIGINS: `http://localhost:${WEB_PORT}`,
  PUBLIC_API_URL: `http://localhost:${API_PORT}`,
  UPLOAD_DIR: uploads,
  SEED_ADMIN_EMAIL: 'admin@northwear.test',
};
for (const k of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'PAYSTACK_SECRET_KEY', 'PAYSTACK_PUBLIC_KEY', 'FASHN_API_KEY']) delete env[k];

// Async on purpose: the in-memory mongod is our child, and it stalls if this
// process's event loop is blocked while it writes its log.
const seedStatus = await new Promise((resolve) => spawn(process.execPath, ['src/seed/index.js'], { cwd: serverDir, env, stdio: 'inherit' }).on('exit', resolve));
if (seedStatus !== 0) {
  await mongo.stop();
  process.exit(seedStatus || 1);
}

const api = spawn(process.execPath, ['src/index.js'], { cwd: serverDir, env, stdio: 'inherit' });

const stop = async () => {
  api.kill();
  await mongo.stop();
  fs.rmSync(uploads, { recursive: true, force: true });
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
api.on('exit', async (code) => {
  await mongo.stop();
  process.exit(code ?? 0);
});
