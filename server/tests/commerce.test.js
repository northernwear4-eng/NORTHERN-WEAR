import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import env from '../src/config/env.js';
import { Style, Fabric, Cart, User, Order, Payment, Staff, Setting, Appointment, MeasurementProfile, Review } from '../src/models/index.js';
import { clearSettingsCache } from '../src/services/settings.js';
import { outbox } from '../src/services/email/mailer.js';
import { onOrderUpdate } from '../src/services/events.js';
import { sendDueReminders } from '../src/services/appointments.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
const DAY = 86_400_000;
let style;
let fabricA;
let fabricB;

const HOURS = [1, 2, 3, 4].map((day) => ({ day, open: '09:00', close: '18:00' })).concat([{ day: 5, open: '14:30', close: '18:00' }, { day: 6, open: '10:00', close: '16:00' }]);

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  clearSettingsCache();
  outbox.length = 0;
  [fabricA, fabricB] = await Fabric.create([
    { name: 'White Voile', material: 'voile', pricePerYard: 4000, hex: '#ffffff' },
    { name: 'Navy Shadda', material: 'shadda', pricePerYard: 9000, hex: '#1b2a4a' },
  ]);
  const unlisted = await Fabric.create({ name: 'Red Ankara', material: 'ankara', pricePerYard: 3000 });
  style = await Style.create({
    name: 'Test Babban Riga',
    category: 'babban_riga',
    gender: 'men',
    basePrice: 100000,
    turnaroundDays: 21,
    allowedFabrics: [fabricA._id, fabricB._id],
    defaultFabric: fabricA._id,
    optionGroups: [
      { key: 'collar', label: 'Collar', options: [{ key: 'round', label: 'Round' }, { key: 'mandarin', label: 'Mandarin', priceDelta: 5000 }] },
      { key: 'embroidery', label: 'Embroidery', type: 'multi', required: false, options: [{ key: 'chest', label: 'Chest', priceDelta: 15000 }, { key: 'cuffs', label: 'Cuffs', priceDelta: 8000 }] },
    ],
  });
  style.unlistedFabric = unlisted;
  await Setting.create([
    { key: 'hours', value: HOURS },
    { key: 'orders.depositPct', value: 50 },
  ]);
});

async function account(roles = ['customer'], email = `u${crypto.randomUUID().slice(0, 8)}@example.com`) {
  const u = new User({ name: 'Ibrahim Musa', email, roles, emailVerified: true, phone: '+2348067654321' });
  await u.setPassword('kaftan-2026');
  await u.save();
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password: 'kaftan-2026' }).expect(200);
  return { agent, user: u, auth: { Authorization: `Bearer ${res.body.data.accessToken}` } };
}

const checkoutBody = (cart, over = {}) => ({
  contact: { name: 'Ibrahim Musa', email: 'ibrahim@example.com', phone: '08067654321' },
  delivery: { method: 'pickup' },
  measurements: cart.items.map((i) => ({ itemId: i.id, mode: 'later' })),
  paymentPlan: 'full',
  ...over,
});

/** Adds the test style to the bag and returns the cart view. */
async function addToBag(agent, auth = {}, body = {}) {
  const res = await agent.post('/api/v1/cart/items').set(auth).send({ style: String(style._id), selections: { collar: 'mandarin' }, ...body }).expect(201);
  return res.body.data.cart;
}

const paystackSign = (raw) => crypto.createHmac('sha512', env.PAYSTACK_SECRET_KEY).update(raw).digest('hex');
const paystackEvent = (ref, amount, event = 'charge.success') =>
  JSON.stringify({ event, data: { id: 1, reference: ref, amount: Math.round(amount * 100), currency: 'NGN', status: 'success', paid_at: new Date().toISOString() } });

describe('bag', () => {
  test('prices come from the catalogue, never the client, and identical lines merge', async () => {
    const agent = request.agent(app);
    const cart = await addToBag(agent, {}, { unitPrice: 1, selections: { collar: 'mandarin', embroidery: ['chest', 'nonsense'], bogus: 'x' } });
    expect(cart.items[0]).toMatchObject({ unitPrice: 120000, selections: { collar: 'mandarin', embroidery: ['chest'] } });
    expect(cart.items[0].selectionLabels).toEqual(['Collar: Mandarin', 'Embroidery: Chest']);

    const again = await addToBag(agent, {}, { selections: { collar: 'mandarin', embroidery: ['chest'] } });
    expect(again.items).toHaveLength(1);
    expect(again.items[0].qty).toBe(2);
    expect(again.subtotal).toBe(240000);

    const patched = await agent.patch(`/api/v1/cart/items/${again.items[0].id}`).send({ qty: 1, selections: { collar: 'round' } }).expect(200);
    expect(patched.body.data.items[0]).toMatchObject({ qty: 1, unitPrice: 100000 });
  });

  test('rejects fabrics the style is not made in, and repricing flags a change once', async () => {
    const agent = request.agent(app);
    const bad = await agent.post('/api/v1/cart/items').send({ style: String(style._id), fabric: String(style.unlistedFabric._id) }).expect(400);
    expect(bad.body.error.fields.fabric).toBeTruthy();

    await addToBag(agent);
    await Style.updateOne({ _id: style._id }, { basePrice: 110000 });
    const first = await agent.get('/api/v1/cart').expect(200);
    expect(first.body.data.items[0].priceChanged).toEqual({ from: 105000, to: 115000 });
    const second = await agent.get('/api/v1/cart').expect(200);
    expect(second.body.data.items[0].priceChanged).toBeNull();
  });
});

describe('a guest bag that changes hands', () => {
  test('signing up keeps the bag, even when the browser refuses the guest cookie', async () => {
    // No cookie jar: like Safari refusing a third-party cookie. The web app sends its own id instead.
    const guest = { 'X-Guest-Id': crypto.randomUUID() };
    await request(app).post('/api/v1/cart/items').set(guest).send({ style: String(style._id) }).expect(201);
    const bag = await request(app).get('/api/v1/cart').set(guest).expect(200);
    expect(bag.body.data.items).toHaveLength(1);

    const reg = await request(app)
      .post('/api/v1/auth/register')
      .set(guest)
      .send({ name: 'Musa Bello', email: 'musa@example.com', phone: '08031234567', password: 'needle-and-thread-1' })
      .expect(201);
    const auth = { Authorization: `Bearer ${reg.body.data.accessToken}` };
    const mine = await request(app).get('/api/v1/cart').set(auth).expect(200);
    expect(mine.body.data.items.map((i) => i.style.name)).toEqual(['Test Babban Riga']);
    // The guest bag is gone, not duplicated.
    expect((await request(app).get('/api/v1/cart').set(guest).expect(200)).body.data.items).toHaveLength(0);
  });

  test('signing in folds the guest bag into the one already on the account', async () => {
    const { user } = await account();
    await Cart.create({ user: user._id, items: [{ style: style._id, fabric: fabricB._id, qty: 1, unitPrice: 100000 }] });
    const guest = { 'X-Guest-Id': crypto.randomUUID() };
    await request(app).post('/api/v1/cart/items').set(guest).send({ style: String(style._id) }).expect(201);
    const login = await request(app).post('/api/v1/auth/login').set(guest).send({ email: user.email, password: 'kaftan-2026' }).expect(200);
    const mine = await request(app).get('/api/v1/cart').set({ Authorization: `Bearer ${login.body.data.accessToken}` }).expect(200);
    expect(mine.body.data.items).toHaveLength(2);
  });
});

describe('whose dashboard', () => {
  test('an applicant who never shopped gets a careers dashboard; a fitting brings the shop back', async () => {
    const { agent, user, auth } = await account(['customer', 'applicant']);
    const me = async () => (await agent.get('/api/v1/auth/me').set(auth).expect(200)).body.data.user;
    expect((await me()).hasShopped).toBe(false);

    // An interview is part of applying, not shopping.
    const start = new Date(Date.now() + 3 * DAY);
    await Appointment.create({ user: user._id, type: 'interview', start, end: new Date(start.getTime() + 3_600_000) });
    expect((await me()).hasShopped).toBe(false);

    await Appointment.create({ user: user._id, type: 'fitting', start: new Date(start.getTime() + DAY), end: new Date(start.getTime() + DAY + 3_600_000) });
    expect((await me()).hasShopped).toBe(true);
    // Sign-in carries it too, so the right dashboard shows from the first page.
    const again = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: 'kaftan-2026' }).expect(200);
    expect(again.body.data.user.hasShopped).toBe(true);
  });
});

describe('checkout and payment', () => {
  test('checkout needs an account; the order only exists after the signed webhook', async () => {
    const guest = request.agent(app);
    await addToBag(guest);
    await guest.post('/api/v1/checkout').send({}).expect(401);

    const { agent, auth } = await account();
    const cart = await addToBag(agent, auth);
    const start = await agent.post('/api/v1/checkout').set(auth).send(checkoutBody(cart)).expect(201);
    expect(start.body.data).toMatchObject({ provider: 'mock', amount: 105000 });
    const ref = start.body.data.ref;
    expect(await Order.countDocuments()).toBe(0);
    const pending = await agent.get(`/api/v1/payments/${ref}`).set(auth).expect(200);
    expect(pending.body.data).toMatchObject({ status: 'pending', order: null });

    const paid = await agent.post(`/api/v1/payments/${ref}/mock`).set(auth).send({}).expect(200);
    expect(paid.body.data.status).toBe('success');
    expect(paid.body.data.order.orderNo).toMatch(/^NW-\d+/);

    const order = await Order.findOne().lean();
    expect(order).toMatchObject({ status: 'awaiting_measurements', total: 105000, amountPaid: 105000, balanceDue: 0, paymentRef: ref });
    expect(order.items[0]).toMatchObject({ styleName: 'Test Babban Riga', fabricName: 'White Voile', measurementMode: 'later', measurementsSnapshot: null });
    expect((await Cart.findOne({ user: order.user }).lean()).items).toHaveLength(0);
    expect(outbox.find((m) => m.templateName === 'orderConfirmation')).toBeTruthy();

    // A second "pay" (double click, replayed event) never creates a second order.
    await agent.post(`/api/v1/payments/${ref}/mock`).set(auth).send({}).expect(200);
    expect(await Order.countDocuments()).toBe(1);
  });

  test('deposit plan, delivery fee, measurement profile and stale total', async () => {
    const { agent, auth, user } = await account();
    const profile = await MeasurementProfile.create({ user: user._id, label: 'Me', values: { chest: 104, waist: 92 } });
    const cart = await addToBag(agent, auth);
    const body = checkoutBody(cart, {
      paymentPlan: 'deposit',
      delivery: { method: 'delivery', address: { line1: '12 Ahmadu Bello Way', city: 'Kaduna', state: 'Kaduna' } },
      measurements: [{ itemId: cart.items[0].id, mode: 'profile', profile: String(profile._id) }],
    });
    // 105,000 + 6,500 delivery outside Kano = 111,500 → deposit 55,800 (rounded up to ₦100)
    const stale = await agent.post('/api/v1/checkout').set(auth).send({ ...body, expectedTotal: 105000 }).expect(409);
    expect(stale.body.error.code).toBe('PRICE_CHANGED');
    const start = await agent.post('/api/v1/checkout').set(auth).send({ ...body, expectedTotal: 111500 }).expect(201);
    expect(start.body.data.amount).toBe(55800);

    await agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(auth).send({}).expect(200);
    const order = await Order.findOne().lean();
    expect(order).toMatchObject({ status: 'received', total: 111500, deliveryFee: 6500, amountPaid: 55800, balanceDue: 55700, paymentPlan: 'deposit' });
    expect(order.items[0].measurementsSnapshot.values.chest).toBe(104);
  });

  test('someone else’s profile cannot be used', async () => {
    const other = await account();
    const theirs = await MeasurementProfile.create({ user: other.user._id, label: 'Theirs', values: { chest: 100 } });
    const { agent, auth } = await account();
    const cart = await addToBag(agent, auth);
    await agent
      .post('/api/v1/checkout')
      .set(auth)
      .send(checkoutBody(cart, { measurements: [{ itemId: cart.items[0].id, mode: 'profile', profile: String(theirs._id) }] }))
      .expect(400);
  });
});

describe('paystack webhook', () => {
  beforeAll(() => {
    env.PAYSTACK_SECRET_KEY = 'sk_test_webhook_secret';
  });
  afterAll(() => {
    delete env.PAYSTACK_SECRET_KEY;
  });

  async function pendingPayment(amount = 105000) {
    const { agent, auth, user } = await account();
    const cart = await addToBag(agent, auth);
    const start = await agent.post('/api/v1/checkout').set(auth).send(checkoutBody(cart)).expect(201);
    // Pretend this checkout went through Paystack.
    await Payment.updateOne({ ref: start.body.data.ref }, { provider: 'paystack', amount });
    return { ref: start.body.data.ref, user };
  }
  const post = (raw, sig) => request(app).post('/api/v1/webhooks/paystack').set('Content-Type', 'application/json').set('x-paystack-signature', sig).send(raw);

  test('rejects a bad signature and changes nothing', async () => {
    const { ref } = await pendingPayment();
    const raw = paystackEvent(ref, 105000);
    await post(raw, 'deadbeef'.repeat(16)).expect(401);
    await post(raw, crypto.createHmac('sha512', 'wrong-key').update(raw).digest('hex')).expect(401);
    expect((await Payment.findOne({ ref })).status).toBe('pending');
    expect(await Order.countDocuments()).toBe(0);
  });

  test('a verified event creates the order once, however often it is delivered', async () => {
    const { ref } = await pendingPayment();
    const raw = paystackEvent(ref, 105000);
    await post(raw, paystackSign(raw)).expect(200);
    await Promise.all([post(raw, paystackSign(raw)), post(raw, paystackSign(raw))]);
    expect(await Order.countDocuments()).toBe(1);
    expect((await Payment.findOne({ ref })).status).toBe('success');
  });

  test('an amount that does not match fails the payment and creates no order', async () => {
    const { ref } = await pendingPayment();
    const raw = paystackEvent(ref, 100);
    await post(raw, paystackSign(raw)).expect(200);
    expect((await Payment.findOne({ ref })).status).toBe('failed');
    expect(await Order.countDocuments()).toBe(0);
  });
});

describe('production board', () => {
  async function placeOrder(plan = 'full') {
    const customer = await account();
    const profile = await MeasurementProfile.create({ user: customer.user._id, label: 'Me', values: { chest: 104 } });
    const cart = await addToBag(customer.agent, customer.auth);
    const start = await customer.agent
      .post('/api/v1/checkout')
      .set(customer.auth)
      .send(checkoutBody(cart, { paymentPlan: plan, measurements: [{ itemId: cart.items[0].id, mode: 'profile', profile: String(profile._id) }] }))
      .expect(201);
    await customer.agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(customer.auth).send({}).expect(200);
    return { customer, order: await Order.findOne({ paymentRef: start.body.data.ref }) };
  }

  test('assigning a tailor logs who and when, emails them, rings their bell and fills their bench', async () => {
    const { customer, order } = await placeOrder();
    const manager = await account(['staff']);
    const tailor = await account(['staff']);
    await User.updateOne({ _id: manager.user._id }, { name: 'Hauwa Garba' });
    await User.updateOne({ _id: tailor.user._id }, { name: 'Musa Bello' });
    const [musa, hauwa] = await Staff.create([
      { user: tailor.user._id, title: 'Master tailor' },
      { user: manager.user._id, title: 'Workshop manager' },
    ]);
    const bench = () => tailor.agent.get('/api/v1/admin/orders/mine').set(tailor.auth).expect(200);
    expect((await bench()).body.data).toEqual({ staffId: String(musa._id), items: [] });

    outbox.length = 0;
    const before = Date.now() - 1000;
    const body = { assignedStaff: [String(musa._id), String(hauwa._id)], dueDate: '2027-01-12T12:00:00+01:00' };
    const res = await manager.agent.patch(`/api/v1/admin/orders/${order._id}`).set(manager.auth).send(body).expect(200);

    // Who has it, since when, and who said so.
    const held = res.body.data.holders.find((h) => h.staffId === String(musa._id));
    expect(held).toMatchObject({ name: 'Musa Bello', title: 'Master tailor', assignedBy: 'Hauwa Garba' });
    expect(new Date(held.since).getTime()).toBeGreaterThanOrEqual(before);

    // Musa is emailed; Hauwa put herself on it, so she isn't.
    const mails = outbox.filter((m) => m.templateName === 'orderAssigned');
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: tailor.user.email, data: { name: 'Musa Bello', orderNo: order.orderNo, assignedBy: 'Hauwa Garba', items: ['Test Babban Riga'], measurementsNeeded: false } });
    expect(mails[0].data.url).toContain(`/admin/orders/${order._id}`);

    // One time-stamped log of everything, newest first.
    const log = res.body.data.activity;
    expect(log.map((a) => a.text)).toEqual(expect.arrayContaining(['Placed the order', 'Assigned Musa Bello', 'Assigned Hauwa Garba', 'Set the promised date to 12 Jan 2027']));
    expect(log.at(-1)).toMatchObject({ type: 'placed', actor: 'customer', by: 'Ibrahim Musa' });
    expect(log.find((a) => a.text === 'Assigned Musa Bello')).toMatchObject({ by: 'Hauwa Garba', actor: 'team' });
    expect(log.every((a, i) => i === 0 || new Date(log[i - 1].at) >= new Date(a.at))).toBe(true);

    // Saving the same thing again (the same day at another hour too) changes nothing and tells nobody twice.
    outbox.length = 0;
    const again = await manager.agent.patch(`/api/v1/admin/orders/${order._id}`).set(manager.auth).send({ ...body, dueDate: '2027-01-12T00:30:00+01:00' }).expect(200);
    expect(again.body.data.activity).toHaveLength(log.length);
    expect(outbox).toHaveLength(0);

    // Musa's bell and bench.
    const bell = await tailor.agent.get('/api/v1/admin/desk/notifications').set(tailor.auth).expect(200);
    expect(bell.body.data.items.find((n) => n.kind === 'assignment')).toMatchObject({ title: `${order.orderNo} is yours`, unread: true, to: `/admin/orders/${order._id}` });
    expect(bell.body.data.items.find((n) => n.kind === 'assignment').body).toContain('From Hauwa Garba');
    const mine = (await bench()).body.data.items;
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ id: String(order._id), orderNo: order.orderNo, assignedBy: 'Hauwa Garba' });
    expect(mine[0].since).toBeTruthy();
    // Hauwa's own bell doesn't ring for work she gave herself.
    const hers = await manager.agent.get('/api/v1/admin/desk/notifications').set(manager.auth).expect(200);
    expect(hers.body.data.items.some((n) => n.kind === 'assignment')).toBe(false);

    // Stage moves land in the log with the person who made them; taking Musa off is logged and his bench empties.
    await manager.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(manager.auth).send({ status: 'cutting' }).expect(200);
    const off = await manager.agent.patch(`/api/v1/admin/orders/${order._id}`).set(manager.auth).send({ assignedStaff: [String(hauwa._id)] }).expect(200);
    expect(off.body.data.activity.slice(0, 2).map((a) => [a.by, a.text])).toEqual([
      ['Hauwa Garba', 'Took Musa Bello off the work'],
      ['Hauwa Garba', 'Moved it to Cutting'],
    ]);
    expect(off.body.data.holders.map((h) => h.name)).toEqual(['Hauwa Garba']);
    expect((await bench()).body.data.items).toHaveLength(0);
    const later = await tailor.agent.get('/api/v1/admin/desk/notifications').set(tailor.auth).expect(200);
    expect(later.body.data.items.some((n) => n.title === `You're off ${order.orderNo}`)).toBe(true);

    // Stored once each: two assignments, the date, one removal. The customer sees none of it.
    expect((await Order.findById(order._id)).activity.map((a) => a.type)).toEqual(['assigned', 'assigned', 'due_date', 'unassigned']);
    const theirs = await customer.agent.get(`/api/v1/orders/${order._id}`).set(customer.auth).expect(200);
    expect(theirs.body.data.activity).toBeUndefined();
    expect(theirs.body.data.holders).toBeUndefined();
  });

  test('moving a card writes the timeline, emails the customer and pushes a live update', async () => {
    const { customer, order } = await placeOrder();
    const staff = await account(['staff']);
    await customer.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(customer.auth).send({ status: 'cutting' }).expect(403);

    const events = [];
    const off = onOrderUpdate(String(order._id), (e) => events.push(e));
    outbox.length = 0;
    const res = await staff.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(staff.auth).send({ status: 'cutting', note: 'Cut this morning.' }).expect(200);
    off();
    expect(res.body.data.status).toBe('cutting');
    expect(res.body.data.timeline.at(-1)).toMatchObject({ status: 'cutting', note: 'Cut this morning.', by: 'Ibrahim Musa' });
    expect(events).toEqual([{ status: 'cutting', from: 'received' }]);
    expect(outbox.find((m) => m.templateName === 'orderStatus')?.data.statusLabel).toBe('Cutting');

    const mine = await customer.agent.get(`/api/v1/orders/${order._id}`).set(customer.auth).expect(200);
    expect(mine.body.data.status).toBe('cutting');
    expect(mine.body.data.internalNotes).toBeUndefined();
  });

  test('a balance blocks delivery until it is paid', async () => {
    const { order } = await placeOrder('deposit');
    const staff = await account(['staff']);
    const blocked = await staff.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(staff.auth).send({ status: 'delivered' }).expect(409);
    expect(blocked.body.error.message).toMatch(/to pay/);
    await staff.agent.post(`/api/v1/admin/orders/${order._id}/payments`).set(staff.auth).send({ amount: order.balanceDue, method: 'cash' }).expect(201);
    await staff.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(staff.auth).send({ status: 'delivered' }).expect(200);
    const fresh = await Order.findById(order._id).lean();
    expect(fresh).toMatchObject({ status: 'delivered', balanceDue: 0, amountPaid: fresh.total });
  });

  test('the tracking stream delivers a status change', async () => {
    const { customer, order } = await placeOrder();
    const staff = await account(['staff']);
    const view = await customer.agent.get(`/api/v1/orders/${order._id}`).set(customer.auth).expect(200);
    const server = app.listen(0);
    const { port } = server.address();
    const ctrl = new AbortController();
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/orders/${order._id}/stream?token=${encodeURIComponent(view.body.data.streamToken)}`, { signal: ctrl.signal });
    expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
    const reader = res.body.getReader();
    await new Promise((r) => setTimeout(r, 150));
    await staff.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(staff.auth).send({ status: 'confirmed' }).expect(200);
    let text = '';
    const deadline = Date.now() + 5000;
    while (!text.includes('event: order') && Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      text += new TextDecoder().decode(value);
    }
    ctrl.abort();
    server.close();
    expect(text).toContain('event: order');
    expect(text).toContain('"status":"confirmed"');
  });

  test('reviews: only after delivery, hidden until approved', async () => {
    const { customer, order } = await placeOrder();
    await customer.agent.post('/api/v1/reviews').set(customer.auth).send({ order: String(order._id), rating: 5 }).expect(409);
    await Order.updateOne({ _id: order._id }, { status: 'delivered' });
    const r = await customer.agent.post('/api/v1/reviews').set(customer.auth).send({ order: String(order._id), rating: 5, text: 'Fits beautifully.' }).expect(201);
    await customer.agent.post('/api/v1/reviews').set(customer.auth).send({ order: String(order._id), rating: 4 }).expect(409);

    let pub = await request(app).get(`/api/v1/styles/${style.slug}/reviews`).expect(200);
    expect(pub.body.data.summary.count).toBe(0);
    const staff = await account(['staff']);
    await staff.agent.patch(`/api/v1/admin/reviews/${r.body.data.id}`).set(staff.auth).send({ approved: true }).expect(200);
    pub = await request(app).get(`/api/v1/styles/${style.slug}/reviews`).expect(200);
    expect(pub.body.data.summary).toMatchObject({ count: 1, average: 5 });
    expect(pub.body.data.items[0].author).toBe('Ibrahim M.');
    expect(await Review.countDocuments()).toBe(1);
  });
});

describe('the customer’s own fabric', () => {
  const own = { description: 'Navy Swiss voile, a gift from my uncle', yards: 10, handover: 'dropoff' };

  test('priced as the making alone, kept apart in the bag, and offered only where we make from customers’ cloth', async () => {
    const agent = request.agent(app);
    // Babban riga making is ₦75,000; the mandarin collar is +₦5,000 either way.
    const cart = await addToBag(agent, {}, { ownFabric: own });
    expect(cart.items[0]).toMatchObject({ unitPrice: 80000, fabric: null, ownFabric: { description: own.description, yards: 10, handover: 'dropoff' } });

    const merged = await addToBag(agent, {}, { ownFabric: own });
    expect(merged.items).toHaveLength(1);
    expect(merged.items[0].qty).toBe(2);
    const ours = await addToBag(agent);
    expect(ours.items).toHaveLength(2);

    // Back to one of our fabrics: full price, no own fabric.
    const line = merged.items[0].id;
    const back = await agent.patch(`/api/v1/cart/items/${line}`).send({ fabric: String(fabricB._id) }).expect(200);
    expect(back.body.data.items.find((i) => i.id === line)).toMatchObject({ unitPrice: 105000, ownFabric: null, fabric: { name: 'Navy Shadda' } });

    const suit = await Style.create({ name: 'Two-Piece Suit', category: 'suit', gender: 'men', basePrice: 250000, published: true, allowedFabrics: [fabricA._id] });
    const no = await agent.post('/api/v1/cart/items').send({ style: String(suit._id), ownFabric: own }).expect(400);
    expect(no.body.error.fields.ownFabric).toBeTruthy();
    const vague = await agent.post('/api/v1/cart/items').send({ style: String(style._id), ownFabric: { description: 'x', handover: 'pigeon' } }).expect(422);
    expect(Object.keys(vague.body.error.fields)).toEqual(expect.arrayContaining(['ownFabric.description', 'ownFabric.handover']));
  });

  test('the order waits for the cloth: no cutting until the workshop marks it received', async () => {
    const customer = await account();
    const profile = await MeasurementProfile.create({ user: customer.user._id, label: 'Me', values: { chest: 104 } });
    const cart = await addToBag(customer.agent, customer.auth, { ownFabric: own });
    const start = await customer.agent
      .post('/api/v1/checkout')
      .set(customer.auth)
      .send(checkoutBody(cart, { measurements: [{ itemId: cart.items[0].id, mode: 'profile', profile: String(profile._id) }] }))
      .expect(201);
    outbox.length = 0;
    await customer.agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(customer.auth).send({}).expect(200);
    const order = await Order.findOne({ paymentRef: start.body.data.ref });
    expect(order.total).toBe(80000);
    expect(order.items[0].ownFabric).toMatchObject({ description: own.description, yards: 10, handover: 'dropoff' });
    expect(order.timeline[0].note).toContain('once your fabric reaches us');

    // The confirmation tells them where to bring it and what to write on it.
    const mail = outbox.find((m) => m.templateName === 'orderConfirmation');
    expect(mail.data.ownFabric).toMatchObject({ courier: false, address: '14 Bompai Road, Nassarawa, Kano' });
    expect(mail.data.ownFabric.items[0]).toContain('Navy Swiss voile');
    expect(mail.data.items[0].fabric).toBe('In your own fabric');

    const staff = await account(['staff']);
    const mine = await customer.agent.get(`/api/v1/orders/${order._id}`).set(customer.auth).expect(200);
    expect(mine.body.data).toMatchObject({ awaitingFabric: true, items: [{ ownFabric: { receivedAt: null } }] });

    const blocked = await staff.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(staff.auth).send({ status: 'cutting' }).expect(409);
    expect(blocked.body.error.fields.status).toBe('Fabric not received');

    const itemId = String(order.items[0]._id);
    const got = await staff.agent.post(`/api/v1/admin/orders/${order._id}/items/${itemId}/fabric`).set(staff.auth).send({ received: true }).expect(200);
    expect(got.body.data.awaitingFabric).toBe(false);
    expect(got.body.data.items[0].ownFabric).toMatchObject({ receivedBy: 'Ibrahim Musa' });
    expect(got.body.data.items[0].ownFabric.receivedAt).toBeTruthy();
    expect(got.body.data.activity[0]).toMatchObject({ by: 'Ibrahim Musa', detail: 'Your fabric for the Test Babban Riga has arrived at the workshop.' });
    // Ticking it twice changes nothing.
    const twice = await staff.agent.post(`/api/v1/admin/orders/${order._id}/items/${itemId}/fabric`).set(staff.auth).send({ received: true }).expect(200);
    expect(twice.body.data.timeline).toHaveLength(got.body.data.timeline.length);

    await staff.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(staff.auth).send({ status: 'cutting' }).expect(200);
    const after = await customer.agent.get(`/api/v1/orders/${order._id}`).set(customer.auth).expect(200);
    expect(after.body.data.timeline.some((t) => t.note === 'Your fabric for the Test Babban Riga has arrived at the workshop.')).toBe(true);
    expect(after.body.data.items[0].ownFabric.receivedBy).toBeNull(); // staff names stay inside

    // Customers can't tick it themselves.
    await customer.agent.post(`/api/v1/admin/orders/${order._id}/items/${itemId}/fabric`).set(customer.auth).send({ received: true }).expect(403);
  });
});

describe('bookings', () => {
  /** A Monday at least a week out, as YYYY-MM-DD in Kano. */
  const nextMonday = () => {
    const d = new Date(Date.now() + 8 * DAY);
    while (d.getUTCDay() !== 1) d.setTime(d.getTime() + DAY);
    return d.toISOString().slice(0, 10);
  };
  const at = (day, hhmm) => new Date(`${day}T${hhmm}:00+01:00`).toISOString();

  test('slots follow opening hours and staff rotas, and a full slot disappears', async () => {
    const u1 = await account(['staff']);
    const u2 = await account(['staff']);
    await Staff.create([
      { user: u1.user._id, title: 'Tailor', availability: [{ day: 1, start: '10:00', end: '12:00' }] },
      { user: u2.user._id, title: 'Stylist', availability: [{ day: 1, start: '10:00', end: '11:00' }, { day: 5, start: '09:00', end: '18:00' }] },
    ]);
    const monday = nextMonday();
    const res = await request(app).get(`/api/v1/appointments/slots?type=fitting&from=${monday}&days=5`).expect(200);
    const mon = res.body.data.days[0];
    expect(mon.slots.map((s) => [s.time, s.available])).toEqual([['10:00', 2], ['10:30', 2], ['11:00', 1], ['11:30', 1]]);
    // Friday opens after Jumu'ah prayers.
    const fri = res.body.data.days[4];
    expect(fri.slots[0].time).toBe('14:30');

    const book = (body) => request(app).post('/api/v1/appointments').send({ type: 'fitting', start: at(monday, '10:00'), guest: { name: 'Musa Danjuma', phone: '08091112233' }, ...body });
    const a = await book().expect(201);
    expect(a.body.data).toMatchObject({ status: 'confirmed', type: 'fitting' });
    await book().expect(201);
    const full = await book().expect(409);
    expect(full.body.error.code).toBe('SLOT_TAKEN');

    const after = await request(app).get(`/api/v1/appointments/slots?type=fitting&from=${monday}&days=1`).expect(200);
    expect(after.body.data.days[0].slots.map((s) => s.time)).toEqual(['10:30', '11:00', '11:30']);
    // Guests must say who they are.
    await request(app).post('/api/v1/appointments').send({ type: 'fitting', start: at(monday, '11:00') }).expect(400);
  });

  test('reminders go out 24 hours and 2 hours before, once each', async () => {
    const u = await account(['customer']);
    const staff = await Staff.create({ user: u.user._id, title: 'Tailor', availability: [] });
    const start = new Date(Date.now() + 3 * DAY);
    await Appointment.create({ type: 'fitting', start, end: new Date(start.getTime() + 30 * 60_000), user: u.user._id, staff: staff._id, createdAt: new Date(Date.now() - DAY) });
    outbox.length = 0;
    expect(await sendDueReminders(new Date(start.getTime() - 30 * 3600_000))).toBe(0);
    expect(await sendDueReminders(new Date(start.getTime() - 23 * 3600_000))).toBe(1);
    expect(await sendDueReminders(new Date(start.getTime() - 22 * 3600_000))).toBe(0);
    expect(await sendDueReminders(new Date(start.getTime() - 90 * 60_000))).toBe(1);
    expect(outbox.filter((m) => m.templateName === 'appointmentReminder').map((m) => m.data.lead)).toEqual(['tomorrow', 'in two hours']);
  });
});
