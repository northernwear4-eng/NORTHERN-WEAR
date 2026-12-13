/**
 * "Your own style": a customer sends a design to be sewn in one of our fabrics, the
 * workshop prices it, and the customer buys it through the normal bag and checkout.
 */
import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Fabric, Order, Setting, Style, StyleRequest, User } from '../src/models/index.js';
import { clearSettingsCache } from '../src/services/settings.js';
import { outbox } from '../src/services/email/mailer.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
let shadda;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  clearSettingsCache();
  outbox.length = 0;
  shadda = await Fabric.create({ name: 'Sky Shadda', material: 'shadda', pricePerYard: 15000, hex: '#8192C1', stock: 40 });
  await Setting.create({ key: 'orders.depositPct', value: 50 });
});

async function account(roles = ['customer'], name = 'Aminu Danladi') {
  const email = `u${crypto.randomUUID().slice(0, 8)}@example.com`;
  const u = new User({ name, email, roles, emailVerified: true, phone: '+2348067654321' });
  await u.setPassword('kaftan-2026');
  await u.save();
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password: 'kaftan-2026' }).expect(200);
  return { agent, user: u, auth: { Authorization: `Bearer ${res.body.data.accessToken}` } };
}

const design = (over = {}) => ({
  fabric: String(shadda._id),
  category: 'senator',
  gender: 'men',
  description: 'Like the photo: short sleeves, a side pocket and tonal embroidery down the placket.',
  photos: [{ url: 'https://res.cloudinary.com/demo/image/upload/v1/style-requests/u/senator.jpg', publicId: 'style-requests/u/senator' }],
  ...over,
});

test('a design is priced by the workshop, bought through the bag, and marked ordered once paid', async () => {
  const customer = await account();
  const staff = await account(['staff'], 'Hauwa Garba');

  // Signed out, there's nobody to send the price to.
  await request(app).post('/api/v1/style-requests').send(design()).expect(401);
  // Half a form comes back as field errors.
  const bad = await customer.agent.post('/api/v1/style-requests').set(customer.auth).send(design({ category: undefined, description: 'short' })).expect(422);
  expect(Object.keys(bad.body.error.fields)).toEqual(expect.arrayContaining(['category', 'description']));

  const sent = await customer.agent.post('/api/v1/style-requests').set(customer.auth).send(design()).expect(201);
  // Senator making ₦28,000 + 4–5 yards at ₦15,000.
  expect(sent.body.data).toMatchObject({ status: 'new', garment: 'Senator', fabric: { name: 'Sky Shadda' }, estimate: { low: 88000, high: 103000 }, quote: null });
  const id = sent.body.data.id;

  // The team sees it in the bell and the list; customers can't reach either.
  const bell = await staff.agent.get('/api/v1/admin/desk/notifications').set(staff.auth).expect(200);
  expect(bell.body.data.items.find((n) => n.kind === 'style')).toMatchObject({ title: 'Aminu Danladi wants their own design made', body: 'Senator in Sky Shadda · needs a price' });
  await customer.agent.get('/api/v1/admin/style-requests').set(customer.auth).expect(403);
  const list = await staff.agent.get('/api/v1/admin/style-requests').set(staff.auth).expect(200);
  expect(list.body.data.items[0]).toMatchObject({ id, customer: { name: 'Aminu Danladi' } });

  // Before it's priced there is nothing to buy.
  const quoted = await staff.agent
    .post(`/api/v1/admin/style-requests/${id}/quote`)
    .set(staff.auth)
    .send({ price: 98000, turnaroundDays: 14, message: 'Tonal thread, as in your photo.' })
    .expect(200);
  expect(quoted.body.data).toMatchObject({ status: 'quoted', quote: { price: 98000, turnaroundDays: 14, by: 'Hauwa Garba' } });
  expect(outbox.find((m) => m.templateName === 'styleQuoted')).toMatchObject({ to: customer.user.email, data: { price: '₦98,000', garment: 'Senator', fabric: 'Sky Shadda' } });

  // The private style is the customer's alone: not in the catalogue, not in anyone else's bag.
  const styleId = quoted.body.data.styleId;
  const style = await Style.findById(styleId).lean();
  expect(style).toMatchObject({ name: 'Custom Senator in Sky Shadda', published: false, basePrice: 98000, customFor: customer.user._id });
  const catalogue = await request(app).get('/api/v1/styles').expect(200);
  expect(JSON.stringify(catalogue.body.data)).not.toContain(styleId);
  const adminStyles = await staff.agent.get('/api/v1/admin/catalogue/styles').set(staff.auth).expect(200);
  expect(adminStyles.body.data.map((s) => s._id)).not.toContain(styleId);
  const stranger = await account();
  await stranger.agent.post('/api/v1/cart/items').set(stranger.auth).send({ style: styleId, fabric: String(shadda._id) }).expect(400);

  // The customer adds it and pays the normal way.
  const added = await customer.agent.post('/api/v1/cart/items').set(customer.auth).send({ style: styleId, fabric: String(shadda._id) }).expect(201);
  expect(added.body.data.cart.items[0]).toMatchObject({ available: true, unitPrice: 98000, style: { custom: true }, fabric: { name: 'Sky Shadda' } });

  // A new price reaches a bag that already holds it.
  await staff.agent.post(`/api/v1/admin/style-requests/${id}/quote`).set(staff.auth).send({ price: 102000, turnaroundDays: 16 }).expect(200);
  const cart = (await customer.agent.get('/api/v1/cart').set(customer.auth).expect(200)).body.data;
  expect(cart.items[0]).toMatchObject({ unitPrice: 102000 });

  const start = await customer.agent
    .post('/api/v1/checkout')
    .set(customer.auth)
    .send({
      contact: { name: 'Aminu Danladi', email: 'aminu@example.com', phone: '08067654321' },
      delivery: { method: 'pickup' },
      measurements: cart.items.map((i) => ({ itemId: i.id, mode: 'later' })),
      paymentPlan: 'full',
    })
    .expect(201);
  await customer.agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(customer.auth).send({}).expect(200);

  const order = await Order.findOne().lean();
  expect(order.items[0]).toMatchObject({ styleName: 'Custom Senator in Sky Shadda', fabricName: 'Sky Shadda', turnaroundDays: 16 });
  const mine = await customer.agent.get('/api/v1/style-requests/mine').set(customer.auth).expect(200);
  expect(mine.body.data[0]).toMatchObject({ status: 'ordered', order: { orderNo: order.orderNo } });
  // Ordered is closed: no more withdrawing or re-pricing.
  await customer.agent.post(`/api/v1/style-requests/${id}/cancel`).set(customer.auth).expect(409);
  await staff.agent.post(`/api/v1/admin/style-requests/${id}/quote`).set(staff.auth).send({ price: 1000, turnaroundDays: 1 }).expect(409);
});

test('withdrawing or turning a design down takes its style out of the bag', async () => {
  const customer = await account();
  const staff = await account(['staff'], 'Hauwa Garba');
  const a = (await customer.agent.post('/api/v1/style-requests').set(customer.auth).send(design()).expect(201)).body.data.id;
  const b = (await customer.agent.post('/api/v1/style-requests').set(customer.auth).send(design({ category: 'agbada', photos: [] })).expect(201)).body.data.id;

  const quoted = (await staff.agent.post(`/api/v1/admin/style-requests/${a}/quote`).set(staff.auth).send({ price: 98000, turnaroundDays: 14 }).expect(200)).body.data;
  await customer.agent.post('/api/v1/cart/items').set(customer.auth).send({ style: quoted.styleId, fabric: String(shadda._id) }).expect(201);
  const withdrawn = await customer.agent.post(`/api/v1/style-requests/${a}/cancel`).set(customer.auth).expect(200);
  expect(withdrawn.body.data.status).toBe('cancelled');
  const cart = (await customer.agent.get('/api/v1/cart').set(customer.auth).expect(200)).body.data;
  expect(cart.items[0].available).toBe(false);

  // Someone else's design isn't theirs to withdraw.
  const other = await account();
  await other.agent.post(`/api/v1/style-requests/${b}/cancel`).set(other.auth).expect(404);

  // A reason is required to turn one down, and the customer is told it.
  await staff.agent.post(`/api/v1/admin/style-requests/${b}/decline`).set(staff.auth).send({ message: '' }).expect(422);
  const declined = await staff.agent
    .post(`/api/v1/admin/style-requests/${b}/decline`)
    .set(staff.auth)
    .send({ message: 'The beading needs a heavier cloth than shadda.' })
    .expect(200);
  expect(declined.body.data).toMatchObject({ status: 'declined', declineMessage: 'The beading needs a heavier cloth than shadda.' });
  expect(outbox.find((m) => m.templateName === 'styleDeclined')).toMatchObject({ to: customer.user.email, data: { garment: 'Agbada' } });
  expect(await StyleRequest.countDocuments({ status: 'new' })).toBe(0);
});
