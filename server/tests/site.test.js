import crypto from 'node:crypto';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { User, Order, Application, BlogPost, Style, Payment, ContactMessage, FAQ, Testimonial, Setting } from '../src/models/index.js';
import { outbox } from '../src/services/email/mailer.js';
import { clearSettingsCache } from '../src/services/settings.js';
import { EMAIL_SAMPLES } from '../src/services/email/samples.js';
import * as templates from '../src/services/email/templates.js';
import { periodBuckets } from '../src/controllers/adminSite.controller.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
const DAY = 86_400_000;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  clearSettingsCache();
  outbox.length = 0;
});

async function account(roles = ['customer'], name = 'Zainab Sani') {
  const email = `u${crypto.randomUUID().slice(0, 8)}@example.com`;
  const u = new User({ name, email, roles, emailVerified: true, phone: '+2348031112233' });
  await u.setPassword('needle-and-thread');
  await u.save();
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password: 'needle-and-thread' }).expect(200);
  return { agent, user: u, auth: { Authorization: `Bearer ${res.body.data.accessToken}` } };
}

const post = (over = {}) => ({
  title: 'Why we still finish buttonholes by hand',
  excerpt: 'A machine buttonhole takes eleven seconds. Ours take twenty minutes each.',
  body: 'Walk past the back bench at about four in the afternoon and you will find Malam Sani with a kaftan on his knee. '.repeat(4),
  coverImage: 'https://images.unsplash.com/photo-1788033955883-e7e938162658',
  coverAlt: 'Embroidery under a lamp',
  tags: ['Craft'],
  published: true,
  ...over,
});

describe('site content', () => {
  test('site details come with defaults on an empty database, and admin changes show at once', async () => {
    const empty = await request(app).get('/api/v1/content/site').expect(200);
    expect(empty.body.data.business.name).toBe('North Wear');
    expect(empty.body.data.hours).toHaveLength(6);
    expect(empty.body.data.home.hero).toHaveLength(2);
    expect(empty.body.data.home.sections.gallery).toBe(true);

    const admin = await account(['admin']);
    const home = empty.body.data.home;
    await admin.agent
      .put('/api/v1/admin/site/settings/home')
      .set(admin.auth)
      .send({ value: { ...home, announcement: { enabled: true, text: 'Closed for Eid on Monday and Tuesday.', ctaLabel: '', ctaTo: '' }, sections: { ...home.sections, gallery: false } } })
      .expect(200);
    const after = await request(app).get('/api/v1/content/site').expect(200);
    expect(after.body.data.home.announcement.text).toBe('Closed for Eid on Monday and Tuesday.');
    expect(after.body.data.home.sections.gallery).toBe(false);
  });

  test('settings are checked with the same rules as the admin form', async () => {
    const admin = await account(['admin']);
    const bad = await admin.agent
      .put('/api/v1/admin/site/settings/hours')
      .set(admin.auth)
      .send({ value: [{ day: 1, open: '18:00', close: '09:00' }] })
      .expect(422);
    expect(bad.body.error.fields['0.close']).toMatch(/before opening/);
    await admin.agent.put('/api/v1/admin/site/settings/nonsense').set(admin.auth).send({ value: 1 }).expect(422);
    // Hours save sorted, and bookings follow them.
    await admin.agent
      .put('/api/v1/admin/site/settings/hours')
      .set(admin.auth)
      .send({ value: [{ day: 6, open: '10:00', close: '14:00' }, { day: 1, open: '09:00', close: '17:00' }] })
      .expect(200);
    const all = await admin.agent.get('/api/v1/admin/site/settings').set(admin.auth).expect(200);
    expect(all.body.data.hours.map((h) => h.day)).toEqual([1, 6]);
    const staff = await account(['staff']);
    await staff.agent.get('/api/v1/admin/site/settings').set(staff.auth).expect(403);
  });

  test('journal: drafts stay hidden, slugs never clash, and stories suggest what to read next', async () => {
    const admin = await account(['admin'], 'Hauwa Abdullahi');
    const a = await admin.agent.post('/api/v1/admin/site/posts').set(admin.auth).send(post()).expect(201);
    const b = await admin.agent.post('/api/v1/admin/site/posts').set(admin.auth).send(post()).expect(201);
    expect(a.body.data.slug).toBe('why-we-still-finish-buttonholes-by-hand');
    expect(b.body.data.slug).toBe('why-we-still-finish-buttonholes-by-hand-2');
    await admin.agent.post('/api/v1/admin/site/posts').set(admin.auth).send(post({ title: 'A draft about linings', published: false })).expect(201);

    const list = await request(app).get('/api/v1/content/posts').expect(200);
    expect(list.body.data.items).toHaveLength(2);
    expect(list.body.data.tags).toEqual([{ tag: 'Craft', count: 2 }]);
    expect(list.body.data.items[0].author.name).toBe('Hauwa Abdullahi');

    const one = await request(app).get(`/api/v1/content/posts/${a.body.data.slug}`).expect(200);
    expect(one.body.data.body).toContain('Malam Sani');
    expect(one.body.data.readMinutes).toBeGreaterThanOrEqual(1);
    expect(one.body.data.more.map((m) => m.slug)).toEqual([b.body.data.slug]);
    await request(app).get('/api/v1/content/posts/a-draft-about-linings').expect(404);

    // Renaming a live story keeps its address, so shared links don't break.
    await admin.agent.put(`/api/v1/admin/site/posts/${a.body.data.id}`).set(admin.auth).send(post({ title: 'Buttonholes, by hand' })).expect(200);
    await request(app).get(`/api/v1/content/posts/${a.body.data.slug}`).expect(200);
  });

  test('testimonials and FAQs can be reordered in one go', async () => {
    const admin = await account(['admin']);
    const ids = [];
    for (const q of ['How long does a kaftan take?', 'Can I bring my own fabric?', 'Do you deliver to Abuja?']) {
      const r = await admin.agent.post('/api/v1/admin/site/faqs').set(admin.auth).send({ question: q, answer: 'Yes, and we will explain how.', topic: 'orders' }).expect(201);
      ids.push(r.body.data.id);
    }
    const re = await admin.agent.put('/api/v1/admin/site/faqs/order').set(admin.auth).send({ ids: [ids[2], ids[0], ids[1]] }).expect(200);
    expect(re.body.data.map((f) => f.id)).toEqual([ids[2], ids[0], ids[1]]);
    const pub = await request(app).get('/api/v1/content/faqs').expect(200);
    expect(pub.body.data[0].question).toBe('Do you deliver to Abuja?');

    await admin.agent.post('/api/v1/admin/site/testimonials').set(admin.auth).send({ name: 'Aminu D.', quote: 'Every one fit on the first try.', published: false }).expect(201);
    expect((await request(app).get('/api/v1/content/testimonials').expect(200)).body.data).toHaveLength(0);
    expect(await Testimonial.countDocuments()).toBe(1);
    expect(await FAQ.countDocuments()).toBe(3);
  });

  test('contact form: saved, the workshop is emailed, the sender gets a reply, bots are ignored', async () => {
    await request(app)
      .post('/api/v1/content/contact')
      .send({ name: 'Musa Abdullahi', email: 'musa@example.com', phone: '0803 123 4567', topic: 'fitting', message: 'Can I bring my son for a fitting on Saturday?' })
      .expect(201);
    const saved = await ContactMessage.findOne().lean();
    expect(saved).toMatchObject({ name: 'Musa Abdullahi', phone: '08031234567', status: 'new' });
    expect(outbox.map((m) => [m.to, m.templateName])).toEqual(
      expect.arrayContaining([
        ['hello@northwear.ng', 'contactReceived'],
        ['musa@example.com', 'contactThanks'],
      ])
    );

    outbox.length = 0;
    await request(app).post('/api/v1/content/contact').send({ name: 'Bot', email: 'bot@example.com', topic: 'other', message: 'Buy cheap followers now!!!', website: 'http://spam.example' }).expect(201);
    expect(await ContactMessage.countDocuments()).toBe(1);
    expect(outbox).toHaveLength(0);

    const bad = await request(app).post('/api/v1/content/contact').send({ name: 'M', email: 'nope', topic: 'other', message: 'hi' }).expect(422);
    expect(Object.keys(bad.body.error.fields)).toEqual(expect.arrayContaining(['name', 'email', 'message']));

    const admin = await account(['admin']);
    const inbox = await admin.agent.get('/api/v1/admin/site/messages').set(admin.auth).expect(200);
    expect(inbox.body.meta.unread).toBe(1);
    const done = await admin.agent.patch(`/api/v1/admin/site/messages/${inbox.body.data[0].id}`).set(admin.auth).send({ status: 'replied' }).expect(200);
    expect(done.body.data.handledBy).toBe(admin.user.name);
  });
});

describe('try-on credit packs', () => {
  test('a pack is paid for through the webhook, credited once, and spent after the daily allowance', async () => {
    const me = await account();
    const packs = await me.agent.get('/api/v1/tryon/credit-packs').set(me.auth).expect(200);
    expect(packs.body.data).toMatchObject({ enabled: true, balance: 0 });
    const pack = packs.body.data.packs.find((p) => p.credits === 15);
    expect(pack.each).toBe(Math.round(pack.price / 15));

    await request(app).post('/api/v1/tryon/credits').send({ pack: pack.id }).expect(401);
    await me.agent.post('/api/v1/tryon/credits').set(me.auth).send({ pack: 'no-such-pack' }).expect(400);
    const init = await me.agent.post('/api/v1/tryon/credits').set(me.auth).send({ pack: pack.id }).expect(201);
    expect(init.body.data).toMatchObject({ amount: pack.price, provider: 'mock' });
    // Nothing is added until the payment is verified.
    expect((await User.findById(me.user._id).lean()).tryOnCredits).toBe(0);

    const paid = await me.agent.post(`/api/v1/payments/${init.body.data.ref}/mock`).set(me.auth).send({ outcome: 'success' }).expect(200);
    expect(paid.body.data.credits).toEqual({ added: 15 });
    expect((await User.findById(me.user._id).lean()).tryOnCredits).toBe(15);
    expect(outbox.find((m) => m.templateName === 'creditsAdded')?.data).toMatchObject({ credits: 15, balance: 15 });

    // The same webhook again changes nothing.
    const { completeFulfilment } = await import('../src/services/payments/fulfil.js');
    await Payment.updateOne({ ref: init.body.data.ref }, { $unset: { 'metadata.fulfilledAt': 1 } });
    await completeFulfilment(await Payment.findOne({ ref: init.body.data.ref }));
    expect((await User.findById(me.user._id).lean()).tryOnCredits).toBe(15);

    const quota = await me.agent.get('/api/v1/tryon/quota').set(me.auth).expect(200);
    expect(quota.body.data).toMatchObject({ credits: 15, remaining: 25 });
  });

  test('switched off by an admin, packs disappear and can’t be bought', async () => {
    await Setting.create({ key: 'tryon.credits', value: { enabled: false, packs: [{ id: 'five', credits: 5, price: 1000 }] } });
    const me = await account();
    const packs = await me.agent.get('/api/v1/tryon/credit-packs').set(me.auth).expect(200);
    expect(packs.body.data).toMatchObject({ enabled: false, packs: [] });
    await me.agent.post('/api/v1/tryon/credits').set(me.auth).send({ pack: 'five' }).expect(400);
  });
});

describe('the admin desk', () => {
  async function seedDesk() {
    const customer = await account(['customer'], 'Aminu Danladi');
    await Order.create({ orderNo: 'NW-1042', user: customer.user._id, items: [{ styleName: 'Classic Kaftan', qty: 1, lineTotal: 85000 }], subtotal: 85000, total: 85000, contact: { name: 'Aminu Danladi', email: 'aminu@example.com', phone: '08035550000' }, status: 'cutting' });
    await Application.create({ user: customer.user._id, details: { name: 'Aminu Lawal', email: 'lawal@example.com', phone: '0803' }, status: 'applied', portfolio: [] });
    return customer;
  }

  test('search finds orders, customers and applicants, limited to what each role may see', async () => {
    await seedDesk();
    const admin = await account(['admin']);
    const all = await admin.agent.get('/api/v1/admin/desk/search?q=aminu').set(admin.auth).expect(200);
    expect(all.body.data.groups.map((g) => g.key)).toEqual(['orders', 'customers', 'applicants']);
    expect(all.body.data.groups[0].items[0]).toMatchObject({ title: 'NW-1042 · Aminu Danladi', to: expect.stringMatching(/^\/admin\/orders\//) });

    const byNumber = await admin.agent.get('/api/v1/admin/desk/search?q=1042').set(admin.auth).expect(200);
    expect(byNumber.body.data.groups[0].items).toHaveLength(1);

    const staff = await account(['staff']);
    const s = await staff.agent.get('/api/v1/admin/desk/search?q=aminu').set(staff.auth).expect(200);
    expect(s.body.data.groups.map((g) => g.key)).toEqual(['orders', 'customers']);

    const tutor = await account(['tutor']);
    const t = await tutor.agent.get('/api/v1/admin/desk/search?q=aminu').set(tutor.auth).expect(200);
    expect(t.body.data.groups).toEqual([]);

    await admin.agent.get('/api/v1/admin/desk/search?q=a').set(admin.auth).expect(422);
    const customer = await account();
    await customer.agent.get('/api/v1/admin/desk/search?q=aminu').set(customer.auth).expect(403);
  });

  test('the bell lists what happened, counts unread, and clears when opened', async () => {
    await seedDesk();
    const admin = await account(['admin']);
    const first = await admin.agent.get('/api/v1/admin/desk/notifications').set(admin.auth).expect(200);
    expect(first.body.data.items.map((n) => n.kind)).toEqual(expect.arrayContaining(['order', 'application']));
    expect(first.body.data.unread).toBe(first.body.data.items.length);

    await admin.agent.post('/api/v1/admin/desk/notifications/seen').set(admin.auth).expect(200);
    const after = await admin.agent.get('/api/v1/admin/desk/notifications').set(admin.auth).expect(200);
    expect(after.body.data.unread).toBe(0);

    // Staff don't see applications.
    const staff = await account(['staff']);
    const s = await staff.agent.get('/api/v1/admin/desk/notifications').set(staff.auth).expect(200);
    expect(s.body.data.items.map((n) => n.kind)).not.toContain('application');
  });
});

describe('analytics', () => {
  test('periods split into days, weeks or months, in Kano time', () => {
    const now = new Date('2026-12-06T23:30:00Z'); // already Monday 7 December in Kano
    expect(periodBuckets('7d', now).at(-1).key).toBe('2026-12-07');
    expect(periodBuckets('30d', now)).toHaveLength(30);
    const weeks = periodBuckets('90d', now);
    expect(weeks).toHaveLength(13);
    expect(weeks.at(-1).from).toBe('2026-12-07'); // weeks start on Monday
    const months = periodBuckets('12m', now);
    expect(months.map((m) => m.key).slice(-2)).toEqual(['2026-11', '2026-12']);
  });

  test('revenue by source, with the period before for comparison', async () => {
    const u = await account();
    const now = Date.now();
    await Payment.create([
      { user: u.user._id, ref: 'A1', purpose: 'order', amount: 85000, status: 'success', paidAt: new Date(now - 2 * DAY) },
      { user: u.user._id, ref: 'A2', purpose: 'enrolment', amount: 60000, status: 'success', paidAt: new Date(now - 3 * DAY) },
      { user: u.user._id, ref: 'A3', purpose: 'tryon_credits', amount: 2500, status: 'success', paidAt: new Date(now - DAY) },
      { user: u.user._id, ref: 'A4', purpose: 'order', amount: 40000, status: 'success', paidAt: new Date(now - 10 * DAY) },
      { user: u.user._id, ref: 'A5', purpose: 'order', amount: 99999, status: 'failed', paidAt: new Date(now - DAY) },
    ]);
    const admin = await account(['admin']);
    const res = await admin.agent.get('/api/v1/admin/site/analytics?period=7d').set(admin.auth).expect(200);
    const r = res.body.data.revenue;
    expect(r.total).toBe(147500);
    expect(r.bySource).toEqual({ orders: 85000, academy: 60000, tryOn: 2500 });
    expect(r.previous).toBe(40000);
    expect(r.series).toHaveLength(7);
    expect(r.series.reduce((s, b) => s + b.total, 0)).toBe(147500);
    expect(res.body.data.orders.openByStage.map((s) => s.status)).not.toContain('delivered');
    await admin.agent.get('/api/v1/admin/site/analytics?period=2y').set(admin.auth).expect(422);
  });
});

describe('emails', () => {
  test('every template has a sample, renders, and escapes what people type', () => {
    const names = Object.keys(templates).filter((k) => typeof templates[k] === 'function');
    expect(Object.keys(EMAIL_SAMPLES).sort()).toEqual(names.sort());
    for (const [name, s] of Object.entries(EMAIL_SAMPLES)) {
      const out = templates[name](s.data);
      expect(out.subject.length).toBeGreaterThan(5);
      expect(out.html).toContain('NORTH WEAR');
      expect(out.text.length).toBeGreaterThan(10);
    }
    const evil = templates.contactReceived({ name: '<script>x</script>', email: 'a@b.co', topic: 'Other', message: '<img src=x onerror=alert(1)>', url: 'http://x' });
    expect(evil.html).not.toContain('<script>');
    expect(evil.html).not.toContain('<img src=x');
  });

  test('admins can preview each email and send themselves a test', async () => {
    const admin = await account(['admin']);
    const list = await admin.agent.get('/api/v1/admin/site/emails').set(admin.auth).expect(200);
    expect(list.body.data.length).toBe(Object.keys(EMAIL_SAMPLES).length);
    const one = await admin.agent.get('/api/v1/admin/site/emails/orderConfirmation').set(admin.auth).expect(200);
    expect(one.body.data.html).toContain('NW-1042');
    await admin.agent.post('/api/v1/admin/site/emails/orderConfirmation/test').set(admin.auth).send({}).expect(200);
    expect(outbox.at(-1)).toMatchObject({ to: admin.user.email, templateName: 'orderConfirmation' });
    await admin.agent.get('/api/v1/admin/site/emails/nope').set(admin.auth).expect(404);
  });
});

describe('search engines and link previews', () => {
  beforeEach(async () => {
    await Style.create({ name: 'Classic Kaftan', slug: 'classic-kaftan', category: 'kaftan', gender: 'men', basePrice: 85000, description: 'A clean kaftan with a hand-finished placket.', images: [] });
    await BlogPost.create({ ...post(), slug: 'buttonholes', author: null });
    await BlogPost.create({ ...post({ title: 'Secret draft', published: false }), slug: 'secret-draft' });
  });

  test('sitemap lists what is published, and robots points to it', async () => {
    const map = await request(app).get('/sitemap.xml').expect(200).expect('Content-Type', /xml/);
    expect(map.text).toContain('/styles/classic-kaftan</loc>');
    expect(map.text).toContain('/blog/buttonholes</loc>');
    expect(map.text).not.toContain('secret-draft');
    const robots = await request(app).get('/robots.txt').expect(200);
    expect(robots.text).toMatch(/Disallow: \/admin/);
    expect(robots.text).toMatch(/Sitemap: http.*\/sitemap\.xml/);
  });

  test('share pages give crawlers a title, description and picture, and send people on', async () => {
    const res = await request(app).get('/api/v1/share?path=/styles/classic-kaftan').expect(200).expect('Content-Type', /html/);
    expect(res.text).toContain('<meta property="og:title" content="Classic Kaftan · North Wear">');
    expect(res.text).toContain('From ₦85,000');
    expect(res.text).toContain('/api/v1/og/style/classic-kaftan.jpg');
    expect(res.text).toMatch(/http-equiv="refresh"/);
    // Unknown pages fall back to the home page's description.
    const other = await request(app).get('/api/v1/share?path=/account/orders').expect(200);
    expect(other.text).toContain('Bespoke tailoring from the North');
    // Text from the database is escaped.
    await Style.create({ name: 'Kaftan "<b>Bold</b>"', slug: 'bold', category: 'kaftan', gender: 'men', basePrice: 1000, images: [] });
    expect((await request(app).get('/api/v1/share?path=/styles/bold')).text).not.toContain('<b>');
  });

  test('Open Graph cards are 1200×630 JPEGs under 300 KB, and missing pages are 404s', async () => {
    const res = await request(app).get('/api/v1/og/style/classic-kaftan.jpg').buffer(true).parse((r, cb) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200).expect('Content-Type', /jpeg/);
    expect(res.body.length).toBeLessThan(300_000);
    const meta = await sharp(res.body).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 630]);
    await request(app).get('/api/v1/og/style/no-such-style.jpg').expect(404);
    await request(app).get('/api/v1/og/post/secret-draft.jpg').expect(404);
  });
});
