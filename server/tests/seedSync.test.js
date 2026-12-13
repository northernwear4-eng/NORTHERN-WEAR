/**
 * seed:sync must bring an older database up to date without wiping anything,
 * and a second run must find nothing left to do.
 */
import { seed } from '../src/seed/index.js';
import { syncSeed } from '../src/seed/sync.js';
import { Application, BlogPost, FAQ, Fabric, Job, Order, Programme, Setting, Style, User } from '../src/models/index.js';
import { posts } from '../src/seed/data/journal.js';
import { startDb, stopDb } from './setup.js';

beforeAll(startDb);
afterAll(stopDb);

const quiet = () => {};

test('adds what is missing, retires old rows, keeps real data, and is idempotent', async () => {
  await seed({ silent: true });

  // Make it look like a database loaded from an older seed...
  await Programme.deleteMany({ title: 'Workshop Apprenticeship' });
  await Job.create({ title: 'Apprentice Tailor (2027 Intake)', slug: 'apprentice-tailor-2027-intake', department: 'Workshop', type: 'apprenticeship', location: 'Kano' });
  await FAQ.deleteMany({ question: { $in: ['How does the apprenticeship work?', 'Do I need my own sewing machine?'] } });
  await Setting.deleteMany({ key: 'tryon.credits' });
  const story = posts.find((p) => p.title.startsWith('Meet the class of January'));
  await BlogPost.updateOne({ title: story.title }, { $set: { body: 'Old wording about a paid apprenticeship.' } });
  await Application.deleteMany({});
  await User.deleteMany({ email: /@example\.com$/, roles: 'applicant' });
  // ...from before the photographed shadda, on a style someone has since edited.
  const shadda = await Fabric.find({ name: { $in: ['Blush Shadda', 'Sky Shadda'] } }, '_id').lean();
  await Style.updateMany({}, { $pull: { allowedFabrics: { $in: shadda.map((f) => f._id) } } });
  await Fabric.deleteMany({ _id: { $in: shadda.map((f) => f._id) } });
  const olive = await Fabric.findOne({ name: 'Olive Shadda' }, '_id').lean();
  await Style.updateOne({ name: 'Kano Babban Riga' }, { $pull: { allowedFabrics: olive._id } }); // taken off by hand
  // ...with real activity that must survive.
  const orders = await Order.countDocuments({});
  const customer = new User({ name: 'Real Customer', email: 'real.customer@example.org', roles: ['customer'] });
  await customer.setPassword('a-real-password');
  await customer.save();

  // A dry run changes nothing.
  const plan = await syncSeed({ log: quiet });
  expect(plan.length).toBeGreaterThanOrEqual(6);
  expect(await Programme.countDocuments({ title: 'Workshop Apprenticeship' })).toBe(0);

  await syncSeed({ apply: true, log: quiet });

  const apprenticeship = await Programme.findOne({ title: 'Workshop Apprenticeship' }).lean();
  expect(apprenticeship.fee).toBe(300000);
  expect(await Job.countDocuments({ slug: 'apprentice-tailor-2027-intake' })).toBe(0); // archived (soft-deleted)
  expect(await Job.countDocuments({ slug: 'apprentice-tailor-2027-intake' }).setOptions({ withDeleted: true })).toBe(1);
  expect(await FAQ.countDocuments({ question: 'How does the apprenticeship work?' })).toBe(1);
  expect(await Setting.countDocuments({ key: 'tryon.credits' })).toBe(1);
  expect((await BlogPost.findOne({ title: story.title }).lean()).body).toBe(story.body);
  expect(await Application.countDocuments({})).toBeGreaterThan(0);
  expect(await Order.countDocuments({})).toBe(orders);
  expect(await User.exists({ _id: customer._id })).toBeTruthy();
  // The new fabrics arrive with their pictures and are offered where the seed lists them...
  const blush = await Fabric.findOne({ name: 'Blush Shadda' }).lean();
  expect(blush.swatch.url).toBe('/media/fabrics/blush-shadda-swatch.jpg');
  expect(blush.images[0].url).toBe('/media/fabrics/blush-shadda.jpg');
  const riga = await Style.findOne({ name: 'Kano Babban Riga' }).lean();
  const offered = riga.allowedFabrics.map(String);
  expect(offered).toContain(String(blush._id));
  // ...but a fabric someone took off a style stays off.
  expect(offered).not.toContain(String(olive._id));

  // Second run: nothing to do.
  expect(await syncSeed({ apply: true, log: quiet })).toEqual([]);
});
