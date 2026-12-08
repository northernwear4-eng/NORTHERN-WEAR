/**
 * The Market: staff list products, shoppers browse and buy them through the
 * same bag and checkout as made-to-measure garments, and stock comes off the
 * shelf only when the payment is confirmed.
 */
import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { MarketCategory, Product, Style, User, Order, Setting } from '../src/models/index.js';
import { clearSettingsCache } from '../src/services/settings.js';
import { outbox } from '../src/services/email/mailer.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
let cloth;
let ready;
let shadda;
let jalabiya;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  clearSettingsCache();
  outbox.length = 0;
  [cloth, ready] = await MarketCategory.create([
    { name: 'Shadda & brocade', defaultUnit: 'yard' },
    { name: 'Ready to wear', defaultUnit: 'piece' },
  ]);
  shadda = await Product.create({ name: 'Midnight Shadda', category: cloth._id, price: 15000, unit: 'yard', minQty: 4, stock: 10, images: [{ url: 'https://example.com/s.jpg' }] });
  jalabiya = await Product.create({
    name: 'White Jalabiya',
    category: ready._id,
    price: 38000,
    variantLabel: 'Size',
    variants: [
      { label: 'L', stock: 2 },
      { label: 'XXL', stock: 1, price: 42000 },
    ],
  });
  await Product.create({ name: 'Hidden Cap', category: ready._id, price: 9000, stock: 5, published: false });
  await Setting.create({ key: 'orders.depositPct', value: 50 });
});

async function account(roles = ['customer']) {
  const email = `u${crypto.randomUUID().slice(0, 8)}@example.com`;
  const u = new User({ name: 'Zainab Lawal', email, roles, emailVerified: true, phone: '+2348031112233' });
  await u.setPassword('needle-and-thread');
  await u.save();
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password: 'needle-and-thread' }).expect(200);
  return { agent, user: u, auth: { Authorization: `Bearer ${res.body.data.accessToken}` } };
}

const checkout = (over = {}) => ({
  contact: { name: 'Zainab Lawal', email: 'zainab@example.com', phone: '08031112233' },
  delivery: { method: 'pickup' },
  measurements: [],
  paymentPlan: 'full',
  ...over,
});

describe('shopping', () => {
  test('categories, filters, search and product pages show only what is on sale', async () => {
    const cats = await request(app).get('/api/v1/market/categories').expect(200);
    expect(cats.body.data.map((c) => [c.name, c.count])).toEqual(
      expect.arrayContaining([
        ['Shadda & brocade', 1],
        ['Ready to wear', 1],
      ])
    );

    const all = await request(app).get('/api/v1/market/products').expect(200);
    expect(all.body.data.map((p) => p.name).sort()).toEqual(['Midnight Shadda', 'White Jalabiya']);

    const byCat = await request(app).get('/api/v1/market/products').query({ category: cloth.slug }).expect(200);
    expect(byCat.body.data.map((p) => p.name)).toEqual(['Midnight Shadda']);
    expect(byCat.body.meta.category.name).toBe('Shadda & brocade');

    await Product.updateOne({ _id: jalabiya._id }, { featured: true });
    const picks = await request(app).get('/api/v1/market/products').query({ featured: '1' }).expect(200);
    expect(picks.body.data.map((p) => p.name)).toEqual(['White Jalabiya']);

    const search = await request(app).get('/api/v1/market/products').query({ q: 'jalab' }).expect(200);
    expect(search.body.data).toHaveLength(1);

    const page = await request(app).get(`/api/v1/market/products/${jalabiya.slug}`).expect(200);
    expect(page.body.data).toMatchObject({ name: 'White Jalabiya', price: 38000, priceVaries: true, variantLabel: 'Size' });
    // Healthy shelves say "in stock"; nearly empty ones say how many are left.
    expect(page.body.data.variants).toEqual([expect.objectContaining({ label: 'L', inStock: true, left: 2 }), expect.objectContaining({ label: 'XXL', price: 42000, left: 1 })]);

    await request(app).get('/api/v1/market/products/hidden-cap').expect(404);
  });
});

describe('the bag', () => {
  test('cloth is sold from its minimum, options must be chosen, and the shelf limits the quantity', async () => {
    const agent = request.agent(app);
    const short = await agent.post('/api/v1/cart/products').send({ product: String(shadda._id), qty: 2 }).expect(400);
    expect(short.body.error.fields.qty).toMatch(/At least 4 yards/);

    const noSize = await agent.post('/api/v1/cart/products').send({ product: String(jalabiya._id), qty: 1 }).expect(400);
    expect(noSize.body.error.fields.variant).toMatch(/size/i);

    const xxl = jalabiya.variants.find((v) => v.label === 'XXL');
    const tooMany = await agent.post('/api/v1/cart/products').send({ product: String(jalabiya._id), variant: String(xxl._id), qty: 2 }).expect(409);
    expect(tooMany.body.error.message).toMatch(/Only 1/);

    await agent.post('/api/v1/cart/products').send({ product: String(shadda._id), qty: 5 }).expect(201);
    // Adding again merges, and is checked as a whole: 5 + 6 is more than the 10 on the roll.
    await agent.post('/api/v1/cart/products').send({ product: String(shadda._id), qty: 6 }).expect(409);
    const added = await agent.post('/api/v1/cart/products').send({ product: String(jalabiya._id), variant: String(xxl._id), qty: 1 }).expect(201);
    const { cart } = added.body.data;
    expect(cart.items).toHaveLength(2);
    expect(cart.items[0]).toMatchObject({ kind: 'product', qty: 5, unitPrice: 15000, product: expect.objectContaining({ unit: 'yard', minQty: 4 }) });
    expect(cart.items[1]).toMatchObject({ variant: expect.objectContaining({ label: 'XXL' }), unitPrice: 42000 });
    expect(cart.subtotal).toBe(5 * 15000 + 42000);

    // Changing the quantity in the bag goes through the same checks.
    await agent.patch(`/api/v1/cart/items/${cart.items[0].id}`).send({ qty: 3 }).expect(400);
    const ok = await agent.patch(`/api/v1/cart/items/${cart.items[0].id}`).send({ qty: 8 }).expect(200);
    expect(ok.body.data.subtotal).toBe(8 * 15000 + 42000);
  });
});

describe('checkout', () => {
  test('a Market-only bag needs no measurements, is paid in full, and takes stock only when paid', async () => {
    const { agent, auth } = await account();
    const l = jalabiya.variants.find((v) => v.label === 'L');
    await agent.post('/api/v1/cart/products').set(auth).send({ product: String(shadda._id), qty: 4 }).expect(201);
    await agent.post('/api/v1/cart/products').set(auth).send({ product: String(jalabiya._id), variant: String(l._id), qty: 2 }).expect(201);

    // Asking for a deposit on ready-made goods still charges the full amount.
    const start = await agent.post('/api/v1/checkout').set(auth).send(checkout({ paymentPlan: 'deposit' })).expect(201);
    expect(start.body.data.amount).toBe(4 * 15000 + 2 * 38000);
    expect((await Product.findById(shadda._id)).stock).toBe(10); // nothing leaves the shelf before payment

    await agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(auth).send({}).expect(200);
    const order = await Order.findOne({}).lean();
    expect(order).toMatchObject({ status: 'received', paymentPlan: 'full', balanceDue: 0, total: 136000 });
    expect(order.items.map((i) => [i.kind, i.productName, i.variantLabel ?? null, i.qty])).toEqual([
      ['product', 'Midnight Shadda', null, 4],
      ['product', 'White Jalabiya', 'L', 2],
    ]);
    expect((await Product.findById(shadda._id)).stock).toBe(6);
    const after = await Product.findById(jalabiya._id);
    expect(after.variants.find((v) => v.label === 'L').stock).toBe(0);
    expect(after.soldCount).toBe(2);

    // The customer's order page knows what kind of order it is and skips measurements.
    const view = await agent.get(`/api/v1/orders/${order._id}`).set(auth).expect(200);
    expect(view.body.data).toMatchObject({ kind: 'market', awaitingMeasurements: false });
    expect(view.body.data.items[1]).toMatchObject({ kind: 'product', name: 'White Jalabiya', variantLabel: 'L' });
    // The bag is empty and the confirmation email names the products.
    expect((await agent.get('/api/v1/cart').set(auth)).body.data.items).toHaveLength(0);
    expect(JSON.stringify(outbox.at(-1))).toMatch(/Midnight Shadda/);

    // Can the order move straight to ready? Yes: no measurements needed for Market goods.
    const admin = await account(['staff']);
    await admin.agent.post(`/api/v1/admin/orders/${order._id}/status`).set(admin.auth).send({ status: 'ready' }).expect(200);
  });

  test('in a mixed bag the deposit is taken on the tailoring, and Market goods are paid in full', async () => {
    const { agent, auth } = await account();
    const style = await Style.create({ name: 'Plain Kaftan', category: 'kaftan', gender: 'men', basePrice: 100000 });
    const t = await agent.post('/api/v1/cart/items').set(auth).send({ style: String(style._id) }).expect(201);
    const tailoredId = t.body.data.addedId;
    await agent.post('/api/v1/cart/products').set(auth).send({ product: String(shadda._id), qty: 4 }).expect(201);

    // Measurements are asked for the garment only; sending one for the cloth is a stale bag.
    const start = await agent
      .post('/api/v1/checkout')
      .set(auth)
      .send(checkout({ paymentPlan: 'deposit', measurements: [{ itemId: tailoredId, mode: 'later' }] }))
      .expect(201);
    expect(start.body.data.amount).toBe(60000 + 50000);
    await agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(auth).send({}).expect(200);
    const order = await Order.findOne({}).lean();
    expect(order).toMatchObject({ status: 'awaiting_measurements', balanceDue: 50000 });
  });
});

describe('sew it for me', () => {
  test('cloth can be sewn into a style: priced from the style, measured, and only the sewing takes a deposit', async () => {
    const { agent, auth } = await account();
    const kaftan = await Style.create({ name: 'Plain Kaftan', category: 'kaftan', gender: 'men', basePrice: 100000 });
    const suit = await Style.create({ name: 'Two-piece Suit', category: 'suit', gender: 'men', basePrice: 250000 });
    await Style.create({ name: 'Grand Agbada', category: 'agbada', gender: 'men', basePrice: 300000, sewingPrice: 70000 });

    // The styles we sew from Market cloth, with the charge and the yards they need. Suits aren't offered.
    const offers = await request(app).get('/api/v1/market/sewing-styles').expect(200);
    const byName = Object.fromEntries(offers.body.data.map((o) => [o.name, o]));
    expect(byName['Plain Kaftan']).toMatchObject({ price: 20000, yards: [4, 5] });
    expect(byName['Grand Agbada']).toMatchObject({ price: 70000 });
    expect(byName['Two-piece Suit']).toBeUndefined();

    // Only cloth by the yard can be sewn, and only into a style we offer.
    const l = jalabiya.variants.find((v) => v.label === 'L');
    await agent.post('/api/v1/cart/products').set(auth).send({ product: String(jalabiya._id), variant: String(l._id), qty: 1, sewing: { style: String(kaftan._id) } }).expect(400);
    const noSuit = await agent.post('/api/v1/cart/products').set(auth).send({ product: String(shadda._id), qty: 4, sewing: { style: String(suit._id) } }).expect(400);
    expect(noSuit.body.error.fields['sewing.style']).toBeTruthy();

    // Five yards sewn into a kaftan, and four plain yards: two lines, never merged, checked against the roll together.
    const sewn = await agent.post('/api/v1/cart/products').set(auth).send({ product: String(shadda._id), qty: 5, sewing: { style: String(kaftan._id), notes: 'Short sleeves' } }).expect(201);
    const sewnId = sewn.body.data.addedId ?? sewn.body.data.cart.items[0].id;
    await agent.post('/api/v1/cart/products').set(auth).send({ product: String(shadda._id), qty: 6 }).expect(409); // 5 + 6 > 10
    await agent.post('/api/v1/cart/products').set(auth).send({ product: String(shadda._id), qty: 4 }).expect(201);
    const { body } = await agent.get('/api/v1/cart').set(auth).expect(200);
    expect(body.data.items).toHaveLength(2);
    const line = body.data.items.find((i) => i.sewing);
    expect(line).toMatchObject({ qty: 5, lineTotal: 5 * 15000 + 20000, sewing: expect.objectContaining({ price: 20000, notes: 'Short sleeves', style: expect.objectContaining({ name: 'Plain Kaftan' }) }) });
    expect(body.data.subtotal).toBe(9 * 15000 + 20000);

    // The sewn line needs measurements; the plain cloth doesn't.
    await agent.post('/api/v1/checkout').set(auth).send(checkout({ paymentPlan: 'deposit' })).expect((r) => expect(r.status).toBeGreaterThanOrEqual(400));
    const start = await agent
      .post('/api/v1/checkout')
      .set(auth)
      .send(checkout({ paymentPlan: 'deposit', measurements: [{ itemId: line.id, mode: 'later' }] }))
      .expect(201);
    // All the cloth is paid now; the deposit (50%) applies only to the sewing charge.
    expect(start.body.data.amount).toBe(9 * 15000 + 10000);
    await agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(auth).send({}).expect(200);

    const order = await Order.findOne({}).lean();
    expect(order).toMatchObject({ status: 'awaiting_measurements', total: 9 * 15000 + 20000, balanceDue: 10000 });
    const sewnItem = order.items.find((i) => i.sewing);
    expect(sewnItem.sewing).toMatchObject({ styleName: 'Plain Kaftan', price: 20000, notes: 'Short sleeves' });
    expect((await Product.findById(shadda._id)).stock).toBe(1);

    const view = await agent.get(`/api/v1/orders/${order._id}`).set(auth).expect(200);
    expect(view.body.data).toMatchObject({ kind: 'mixed', awaitingMeasurements: true });
    expect(view.body.data.items.find((i) => i.sewing)).toMatchObject({ name: 'Midnight Shadda', sewing: expect.objectContaining({ styleName: 'Plain Kaftan', price: 20000 }), measurementMode: 'later' });
    expect(sewnId).toBeTruthy();
  });
});

describe('running the Market', () => {
  test('staff list products with options; customers cannot', async () => {
    const staff = await account(['staff']);
    const body = {
      name: 'Zanna Cap',
      category: String(ready._id),
      price: 18000,
      unit: 'piece',
      variantLabel: 'Size',
      variants: [
        { label: '22 in', stock: 3 },
        { label: '23 in', stock: 0 },
      ],
      images: [{ url: 'https://example.com/cap.jpg', alt: 'An embroidered cap' }],
    };
    const made = await staff.agent.post('/api/v1/admin/market/products').set(staff.auth).send(body).expect(201);
    expect(made.body.data).toMatchObject({ slug: 'zanna-cap', totalStock: 3, stockState: 'low' });

    // Editing keeps each option's id, so bags and orders still point at the right size.
    const before = made.body.data.variants.map((v) => v._id);
    const edited = await staff.agent
      .put(`/api/v1/admin/market/products/${made.body.data.id}`)
      .set(staff.auth)
      .send({ ...body, variants: made.body.data.variants.map((v) => ({ _id: v._id, label: v.label, stock: v.stock + 5 })) })
      .expect(200);
    expect(edited.body.data.variants.map((v) => v._id)).toEqual(before);
    expect(edited.body.data.totalStock).toBe(13);

    const stock = await staff.agent.post(`/api/v1/admin/market/products/${shadda._id}/stock`).set(staff.auth).send({ add: 20 }).expect(200);
    expect(stock.body.data.totalStock).toBe(30);

    const list = await staff.agent.get('/api/v1/admin/market/products').query({ status: 'hidden' }).set(staff.auth).expect(200);
    expect(list.body.data.map((p) => p.name)).toEqual(['Hidden Cap']);
    expect(list.body.meta.health).toMatchObject({ all: 4, published: 3 });

    // A category with products can't be deleted out from under them.
    await staff.agent.delete(`/api/v1/admin/market/categories/${cloth._id}`).set(staff.auth).expect(409);

    const customer = await account();
    await customer.agent.post('/api/v1/admin/market/products').set(customer.auth).send(body).expect(403);
  });

  test('the "was" price must be higher than the price', async () => {
    const staff = await account(['admin']);
    const res = await staff.agent
      .post('/api/v1/admin/market/products')
      .set(staff.auth)
      .send({ name: 'Odd Sale', category: String(cloth._id), price: 10000, compareAtPrice: 9000, unit: 'yard', stock: 5 })
      .expect(422);
    expect(res.body.error.fields.compareAtPrice).toMatch(/higher/);
  });
});
