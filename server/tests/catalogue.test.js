import request from 'supertest';
import { createApp } from '../src/app.js';
import { Style, Fabric, Collection, User } from '../src/models/index.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
const api = () => request(app);

beforeAll(startDb);
afterAll(stopDb);

let navy;
beforeEach(async () => {
  await clearDb();
  navy = await Fabric.create({ name: 'Navy Shadda', material: 'shadda', pricePerYard: 9000, stock: 0 });
  const rows = [
    { name: 'Kano Babban Riga', category: 'babban_riga', gender: 'men', basePrice: 120000, occasions: ['sallah', 'wedding'], featured: true },
    { name: 'Silk Abaya', category: 'abaya', gender: 'women', basePrice: 65000, occasions: ['everyday'] },
    { name: 'Office Shirt', category: 'shirt', gender: 'men', basePrice: 18000, occasions: ['office'] },
    { name: 'Hidden Draft', category: 'shirt', gender: 'men', basePrice: 1000, published: false },
  ];
  const styles = await Style.create(rows.map((r) => ({ ...r, allowedFabrics: [navy._id] })));
  await Collection.create({ name: 'The Sallah Edit', styles: [styles[0]._id] });
});

async function signIn(roles) {
  const user = new User({ name: 'Test Admin', email: `${roles[0]}@example.com`, roles });
  await user.setPassword('NorthWear2026');
  await user.save();
  const res = await api().post('/api/v1/auth/login').send({ email: user.email, password: 'NorthWear2026' });
  return { Authorization: `Bearer ${res.body.data.accessToken}` };
}

describe('public catalogue', () => {
  test('lists published styles with filters, sort and paging meta', async () => {
    const all = await api().get('/api/v1/styles').expect(200);
    expect(all.body.data[0].name).toBe('Kano Babban Riga'); // featured first
    expect(all.body.data.map((s) => s.name)).not.toContain('Hidden Draft');
    expect(all.body.meta).toMatchObject({ total: 3, hasMore: false });

    const men = await api().get('/api/v1/styles?gender=men&sort=price_asc').expect(200);
    expect(men.body.data.map((s) => s.name)).toEqual(['Office Shirt', 'Kano Babban Riga']);

    const cheap = await api().get('/api/v1/styles?maxPrice=70000&occasion=everyday,office').expect(200);
    expect(cheap.body.data).toHaveLength(2);

    const col = await api().get('/api/v1/styles?collection=the-sallah-edit').expect(200);
    expect(col.body.data.map((s) => s.name)).toEqual(['Kano Babban Riga']);

    const paged = await api().get('/api/v1/styles?limit=2&page=1').expect(200);
    expect(paged.body.meta).toMatchObject({ pages: 2, hasMore: true });
  });

  test('style detail includes fabrics and related styles; drafts are hidden', async () => {
    const res = await api().get('/api/v1/styles/kano-babban-riga').expect(200);
    expect(res.body.data.allowedFabrics[0]).toMatchObject({ name: 'Navy Shadda' });
    expect(res.body.data.collections[0].slug).toBe('the-sallah-edit');
    expect(res.body.data.related.length).toBeGreaterThan(0);
    await api().get('/api/v1/styles/hidden-draft').expect(404);
  });

  test('filter options carry counts', async () => {
    const res = await api().get('/api/v1/styles/filters').expect(200);
    expect(res.body.data.categories.find((c) => c.value === 'shirt').count).toBe(1);
    expect(res.body.data.price).toEqual({ min: 18000, max: 120000 });
  });

  test('fabrics list hides stock numbers but says whether it is in stock', async () => {
    const res = await api().get('/api/v1/fabrics').expect(200);
    expect(res.body.data[0]).toMatchObject({ name: 'Navy Shadda', inStock: false });
    expect(res.body.data[0].stock).toBeUndefined();
    const one = await api().get('/api/v1/fabrics/navy-shadda').expect(200);
    expect(one.body.data.styles).toHaveLength(3);
  });
});

describe('admin catalogue', () => {
  const newStyle = { name: 'Arewa Senator', category: 'senator', gender: 'men', basePrice: 55000 };

  test('customers cannot edit the catalogue', async () => {
    const auth = await signIn(['customer']);
    await api().post('/api/v1/admin/catalogue/styles').set(auth).send(newStyle).expect(403);
  });

  test('staff can create, update and delete styles; slug clashes come back as field errors', async () => {
    const auth = await signIn(['staff']);
    const created = await api().post('/api/v1/admin/catalogue/styles').set(auth).send(newStyle).expect(201);
    expect(created.body.data.slug).toBe('arewa-senator');

    const clash = await api().post('/api/v1/admin/catalogue/styles').set(auth).send(newStyle).expect(409);
    expect(clash.body.error.fields.slug).toBeDefined();

    const updated = await api().put(`/api/v1/admin/catalogue/styles/${created.body.data._id}`).set(auth).send({ ...newStyle, name: 'Arewa Senator Suit', basePrice: 60000 }).expect(200);
    expect(updated.body.data).toMatchObject({ slug: 'arewa-senator', basePrice: 60000 }); // slug kept

    await api().delete(`/api/v1/admin/catalogue/styles/${created.body.data._id}`).set(auth).expect(200);
    await api().get('/api/v1/styles/arewa-senator').expect(404);
  });

  test('validation errors map to fields', async () => {
    const auth = await signIn(['admin']);
    const res = await api().post('/api/v1/admin/catalogue/fabrics').set(auth).send({ name: 'X', pricePerYard: -5 }).expect(422);
    expect(Object.keys(res.body.error.fields)).toEqual(expect.arrayContaining(['name', 'material', 'pricePerYard']));
  });

  test('a fabric can carry a picture of the cloth, which customers see and staff can take away', async () => {
    const auth = await signIn(['admin']);
    const picture = { url: 'https://res.cloudinary.com/demo/image/upload/v1/catalogue/fabrics/ankara-close.jpg', publicId: 'catalogue/fabrics/ankara-close', alt: 'Ankara close up' };
    const body = { name: 'Sunset Ankara', material: 'ankara', hex: '#C4572E', pattern: 'print', pricePerYard: 4500, stock: 20, swatch: picture };
    const made = await api().post('/api/v1/admin/catalogue/fabrics').set(auth).send(body).expect(201);
    expect(made.body.data.swatch).toMatchObject(picture);

    // The library card and the fabric page both carry it.
    const list = await api().get('/api/v1/fabrics').expect(200);
    expect(list.body.data.find((f) => f.slug === 'sunset-ankara').swatch.url).toBe(picture.url);
    const page = await api().get('/api/v1/fabrics/sunset-ankara').expect(200);
    expect(page.body.data.swatch.url).toBe(picture.url);

    // A bad picture is a field error; null takes it away and the drawn swatch comes back.
    await api().put(`/api/v1/admin/catalogue/fabrics/${made.body.data._id}`).set(auth).send({ ...body, swatch: { url: '' } }).expect(422);
    const cleared = await api().put(`/api/v1/admin/catalogue/fabrics/${made.body.data._id}`).set(auth).send({ ...body, swatch: null }).expect(200);
    expect(cleared.body.data.swatch ?? null).toBeNull();
    expect(cleared.body.data).toMatchObject({ hex: '#C4572E', pattern: 'print' });
  });
});
