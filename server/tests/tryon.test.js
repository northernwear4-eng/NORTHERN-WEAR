import fs from 'node:fs';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { Style, Fabric, TryOnAsset, TryOnJob, Cart, User } from '../src/models/index.js';
import { localStorage, UPLOAD_ROOT } from '../src/services/storage/local.js';
import { cleanupExpired } from '../src/services/tryon/cleanup.js';
import { clearSettingsCache } from '../src/services/settings.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
let photo; // a small portrait JPEG
let style;
let style2;
let style3;
let fabricA;
let fabricB;

beforeAll(async () => {
  await startDb();
  photo = await sharp({ create: { width: 600, height: 900, channels: 3, background: '#c8b49a' } }).jpeg().toBuffer();
});
afterAll(async () => {
  await stopDb();
  fs.rmSync(UPLOAD_ROOT, { recursive: true, force: true });
});
beforeEach(async () => {
  await clearDb();
  clearSettingsCache();
  [fabricA, fabricB] = await Fabric.create([
    { name: 'White Voile', material: 'voile', pricePerYard: 4000, hex: '#ffffff' },
    { name: 'Navy Shadda', material: 'shadda', pricePerYard: 9000, hex: '#1b2a4a' },
  ]);
  const base = {
    category: 'kaftan',
    gender: 'men',
    basePrice: 45000,
    tryOnEnabled: true,
    allowedFabrics: [fabricA._id, fabricB._id],
    defaultFabric: fabricA._id,
    optionGroups: [{ key: 'collar', label: 'Collar', options: [{ key: 'round', label: 'Round' }, { key: 'mandarin', label: 'Mandarin', priceDelta: 2500 }] }],
  };
  [style, style2, style3] = await Style.create([
    { ...base, name: 'Test Kaftan' },
    { ...base, name: 'Second Kaftan' },
    { ...base, name: 'Third Kaftan' },
  ]);
  for (const s of [style, style2, style3]) {
    await TryOnAsset.create({ style: s._id, garmentImageUrl: 'https://example.com/garment.jpg', category: 'full', isDefault: true });
  }
  await TryOnAsset.create({ style: style._id, fabric: fabricB._id, garmentImageUrl: 'https://example.com/navy.jpg', category: 'full' });
});

/** Signs an upload, uploads the photo, returns its publicId. */
async function upload(agent) {
  const sig = await agent.post('/api/v1/tryon/upload-signature').expect(200);
  const res = await agent.post(sig.body.data.uploadUrl).field('token', sig.body.data.fields.token).attach('file', photo, 'me.jpg').expect(201);
  return res.body.data.publicId;
}

async function waitFor(agent, id, done = (j) => ['succeeded', 'failed'].includes(j.status)) {
  for (let i = 0; i < 100; i++) {
    const res = await agent.get(`/api/v1/tryon/jobs/${id}`);
    if (done(res.body.data)) return res.body.data;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('job did not finish');
}

const job = (publicId, styleId = style._id, extra = {}) => ({ personImage: { publicId }, styleId: String(styleId), consent: true, ...extra });

describe('try-on lifecycle (mock provider)', () => {
  test('guest uploads, renders and gets a private result', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    expect(publicId).toMatch(/^tryon\/g_[0-9a-f-]{36}\//);

    const created = await agent.post('/api/v1/tryon/jobs').send(job(publicId)).expect(202);
    expect(created.body.data.job.status).toMatch(/queued|processing/);
    expect(created.body.data.job.streamToken).toBeTruthy();

    const done = await waitFor(agent, created.body.data.job.id);
    expect(done.status).toBe('succeeded');
    expect(done.resultImageUrl).toMatch(/^\/api\/v1\/files\/tryon\/g_.+\/results\/.+\.jpg\?exp=\d+&sig=/);
    expect(done.style.name).toBe('Test Kaftan');

    const img = await agent.get(done.resultImageUrl).expect(200);
    expect(img.headers['content-type']).toMatch(/jpeg/);
    // Tampered signature is refused
    await agent.get(done.resultImageUrl.replace(/sig=.{4}/, 'sig=AAAA')).expect(403);
  });

  test('requires consent the first time', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    const res = await agent.post('/api/v1/tryon/jobs').send({ personImage: { publicId }, styleId: String(style._id) }).expect(400);
    expect(res.body.error.code).toBe('CONSENT_REQUIRED');
  });

  test('uses the exact fabric when available, otherwise the closest', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    const exact = await agent.post('/api/v1/tryon/jobs').send(job(publicId, style._id, { fabricId: String(fabricB._id) })).expect(202);
    expect(exact.body.data.job.usedClosestFabric).toBe(false);
    const closest = await agent.post('/api/v1/tryon/jobs').send(job(publicId, style2._id, { fabricId: String(fabricB._id) })).expect(202);
    expect(closest.body.data.job.usedClosestFabric).toBe(true);
  });

  test('the same photo and garment within 24 hours returns the cached job', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    const first = await agent.post('/api/v1/tryon/jobs').send(job(publicId)).expect(202);
    const again = await agent.post('/api/v1/tryon/jobs').send(job(publicId)).expect(200);
    expect(again.body.data.cached).toBe(true);
    expect(again.body.data.job.id).toBe(first.body.data.job.id);
    expect(await TryOnJob.countDocuments()).toBe(1);
  });

  test('guests get 2 a day, then a clear quota error', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    await agent.post('/api/v1/tryon/jobs').send(job(publicId, style._id)).expect(202);
    await agent.post('/api/v1/tryon/jobs').send(job(publicId, style2._id)).expect(202);
    const res = await agent.post('/api/v1/tryon/jobs').send(job(publicId, style3._id)).expect(429);
    expect(res.body.error.code).toBe('QUOTA_EXCEEDED');
    const q = await agent.get('/api/v1/tryon/quota').expect(200);
    expect(q.body.data).toMatchObject({ used: 2, limit: 2, remaining: 0, isGuest: true });
    expect(new Date(q.body.data.resetsAt).getTime()).toBeGreaterThan(Date.now());
  });

  test("nobody else can see a job or use someone's photo", async () => {
    const owner = request.agent(app);
    const stranger = request.agent(app);
    const publicId = await upload(owner);
    const created = await owner.post('/api/v1/tryon/jobs').send(job(publicId)).expect(202);
    await stranger.post('/api/v1/tryon/upload-signature').expect(200); // gets its own guest cookie
    await stranger.get(`/api/v1/tryon/jobs/${created.body.data.job.id}`).expect(404);
    await stranger.post('/api/v1/tryon/jobs').send(job(publicId)).expect(403);
  });

  test('a photo with no person fails with NO_PERSON and a friendly message', async () => {
    const agent = request.agent(app);
    const sig = await agent.post('/api/v1/tryon/upload-signature').expect(200);
    const owner = sig.body.data.publicId.split('/')[1];
    const key = `tryon/${owner}/fail-pose-photo`;
    await localStorage.saveBuffer(photo, { key, private: true });
    const created = await agent.post('/api/v1/tryon/jobs').send(job(key)).expect(202);
    const done = await waitFor(agent, created.body.data.job.id);
    expect(done.status).toBe('failed');
    expect(done.error.code).toBe('NO_PERSON');
    expect(done.error.message).toMatch(/full body/);
    // Failed jobs don't use up the quota
    const q = await agent.get('/api/v1/tryon/quota');
    expect(q.body.data.used).toBe(0);
  });

  test('a transient provider error is retried once and then succeeds', async () => {
    const agent = request.agent(app);
    const sig = await agent.post('/api/v1/tryon/upload-signature').expect(200);
    const key = `tryon/${sig.body.data.publicId.split('/')[1]}/fail-transient-photo`;
    await localStorage.saveBuffer(photo, { key, private: true });
    const created = await agent.post('/api/v1/tryon/jobs').send(job(key)).expect(202);
    const done = await waitFor(agent, created.body.data.job.id);
    expect(done.status).toBe('succeeded');
    expect((await TryOnJob.findById(done.id)).attempts).toBe(2);
  });

  test('streams the job over SSE', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    const created = await agent.post('/api/v1/tryon/jobs').send(job(publicId)).expect(202);
    const { id, streamToken } = created.body.data.job;
    const res = await request(app)
      .get(`/api/v1/tryon/jobs/${id}/stream?token=${encodeURIComponent(streamToken)}`)
      .buffer(true)
      .parse((r, cb) => {
        let text = '';
        r.on('data', (c) => (text += c));
        r.on('end', () => cb(null, text));
      })
      .expect(200);
    expect(res.headers['content-type']).toMatch(/text\/event-stream/);
    expect(res.body).toMatch(/event: job/);
    expect(res.body).toMatch(/"status":"succeeded"/);
    // Without the token or the owner's cookie: refused
    await request(app).get(`/api/v1/tryon/jobs/${id}/stream`).expect(404);
  });
});

describe('after the try-on', () => {
  test('feedback, add to cart, and the cart follows the guest into their new account', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    const created = await agent.post('/api/v1/tryon/jobs').send(job(publicId, style._id, { fabricId: String(fabricB._id), selections: { collar: 'mandarin' } })).expect(202);
    const done = await waitFor(agent, created.body.data.job.id);

    await agent.post(`/api/v1/tryon/jobs/${done.id}/feedback`).send({ rating: 1 }).expect(200);
    const cartRes = await agent.post(`/api/v1/tryon/jobs/${done.id}/add-to-cart`).expect(201);
    expect(cartRes.body.data.itemCount).toBe(1);
    await agent.post(`/api/v1/tryon/jobs/${done.id}/add-to-cart`).expect(201); // no duplicate line

    const guestCart = await Cart.findOne({ guestId: { $exists: true } }).lean();
    expect(guestCart.items).toHaveLength(1);
    expect(guestCart.items[0]).toMatchObject({ unitPrice: 47500, selections: { collar: 'mandarin' } });
    expect(String(guestCart.items[0].fabric)).toBe(String(fabricB._id));

    // Sign up: the job and the cart move to the account
    const reg = await agent.post('/api/v1/auth/register').send({ name: 'Musa Bello', email: 'musa@example.com', password: 'babbanriga1' }).expect(201);
    const token = reg.body.data.accessToken;
    const user = await User.findOne({ email: 'musa@example.com' });
    expect(await TryOnJob.countDocuments({ user: user._id })).toBe(1);
    const cart = await Cart.findOne({ user: user._id }).lean();
    expect(cart.items).toHaveLength(1);
    expect(await Cart.countDocuments({ guestId: { $exists: true } })).toBe(0);

    const mine = await agent.get('/api/v1/tryon/jobs?mine=true').set('Authorization', `Bearer ${token}`).expect(200);
    expect(mine.body.data[0]).toMatchObject({ id: done.id, rating: 1, convertedToCart: true });
  });

  test('signed-in users can save their photo and get 10 a day', async () => {
    const agent = request.agent(app);
    const reg = await agent.post('/api/v1/auth/register').send({ name: 'Zainab Ali', email: 'zainab@example.com', password: 'abaya2026x' }).expect(201);
    const auth = { Authorization: `Bearer ${reg.body.data.accessToken}` };
    const sig = await agent.post('/api/v1/tryon/upload-signature').set(auth).expect(200);
    expect(sig.body.data.publicId).toMatch(/^tryon\/u_/);
    const up = await agent.post(sig.body.data.uploadUrl).field('token', sig.body.data.fields.token).attach('file', photo, 'me.jpg').expect(201);
    await agent.post('/api/v1/tryon/jobs').set(auth).send(job(up.body.data.publicId, style._id, { savePhoto: true })).expect(202);

    const saved = await agent.get('/api/v1/tryon/photo').set(auth).expect(200);
    expect(saved.body.data.publicId).toBe(up.body.data.publicId);
    // Consent is remembered on the account
    await agent.post('/api/v1/tryon/jobs').set(auth).send({ personImage: { publicId: up.body.data.publicId }, styleId: String(style2._id) }).expect(202);
    const q = await agent.get('/api/v1/tryon/quota').set(auth).expect(200);
    expect(q.body.data).toMatchObject({ used: 2, limit: 10, isGuest: false });
  });
});

describe('privacy', () => {
  test('"Delete all my try-on photos" removes every file immediately', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    const created = await agent.post('/api/v1/tryon/jobs').send(job(publicId)).expect(202);
    const done = await waitFor(agent, created.body.data.job.id);
    const resultKey = (await TryOnJob.findById(done.id)).resultImage.publicId;
    expect(await localStorage.exists(resultKey, { private: true })).toBe(true);

    await agent.delete('/api/v1/tryon/photos').expect(200);
    expect(await localStorage.exists(publicId, { private: true })).toBe(false);
    expect(await localStorage.exists(resultKey, { private: true })).toBe(false);
    const after = await agent.get(`/api/v1/tryon/jobs/${done.id}`).expect(200);
    expect(after.body.data).toMatchObject({ purged: true, resultImageUrl: null, personImageUrl: null });
    const list = await agent.get('/api/v1/tryon/jobs').expect(200);
    expect(list.body.data).toHaveLength(0);
  });

  test('the daily cleanup deletes photos past their retention date', async () => {
    const agent = request.agent(app);
    const publicId = await upload(agent);
    const created = await agent.post('/api/v1/tryon/jobs').send(job(publicId)).expect(202);
    const done = await waitFor(agent, created.body.data.job.id);
    const { resultImage } = await TryOnJob.findById(done.id);

    await TryOnJob.updateOne({ _id: done.id }, { expiresAt: new Date(Date.now() - 1000) });
    const out = await cleanupExpired();
    expect(out.purgedJobs).toBe(1);
    expect(await localStorage.exists(publicId, { private: true })).toBe(false);
    expect(await localStorage.exists(resultImage.publicId, { private: true })).toBe(false);
    const purged = await TryOnJob.findById(done.id).lean();
    expect(purged.purgedAt).toBeTruthy();
    expect(purged.status).toBe('succeeded'); // kept for analytics, image-free
  });
});
