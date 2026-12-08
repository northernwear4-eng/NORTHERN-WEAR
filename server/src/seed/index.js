/**
 * Seeds the database with demo data. Wipes existing data first.
 *   npm run seed            (refuses to run when NODE_ENV=production)
 *   npm run seed -- --force (override, e.g. a fresh staging database)
 */
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { connectDB, disconnectDB } from '../config/db.js';
import * as M from '../models/index.js';
import { fabrics as fabricRows } from './data/fabrics.js';
import { styles as styleRows, collections as collectionRows } from './data/styles.js';
import { tryOnAssets } from './data/tryonAssets.js';
import { programmes as programmeRows, lessonsFor, assignmentsFor } from './data/academy.js';
import { seedAcademyProgress } from './data/academyProgress.js';
import { jobs as jobRows } from './data/careers.js';
import { testimonials, faqs, settings } from './data/content.js';
import { posts, moreFaqs, contactMessages } from './data/journal.js';
import { seedCommerce } from './data/orders.js';
import { seedCareersProgress } from './data/careersProgress.js';
import { categories as marketCategoryRows, products as productRows } from './data/market.js';

const DEMO_PASSWORD = env.SEED_ADMIN_PASSWORD;

const people = [
  { key: 'admin', name: 'Hauwa Abdullahi', email: env.SEED_ADMIN_EMAIL, roles: ['admin', 'staff', 'customer'] },
  { key: 'tutor', name: 'Malam Sani Garba', email: 'tutor@northwear.test', roles: ['tutor', 'staff'] },
  { key: 'staff', name: 'Yusuf Bello', email: 'staff@northwear.test', roles: ['staff'] },
  { key: 'amina', name: 'Amina Yusuf', email: 'amina@northwear.test', roles: ['customer', 'student'], phone: '+2348031234567' },
  { key: 'ibrahim', name: 'Ibrahim Musa', email: 'ibrahim@northwear.test', roles: ['customer', 'applicant'], phone: '+2348067654321' },
  { key: 'zainab', name: 'Zainab Lawal', email: 'zainab@northwear.test', roles: ['customer'] },
];

const addDays = (d, n) => new Date(new Date(d).getTime() + n * 86400000);
const monthYear = (d) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);

/**
 * Adds Market categories and products from seed data, skipping any that exist
 * (matched by category slug and product name). Shared by the full seed and `seed:sync`.
 */
export async function insertMarket({ categories = marketCategoryRows, products = productRows, by } = {}) {
  const have = new Map((await M.MarketCategory.find({}, 'slug').setOptions({ withDeleted: true }).lean()).map((c) => [c.slug, c._id]));
  const newCategories = categories.filter((c) => !have.has(c.slug));
  const after = have.size; // new categories go after the ones the shop already has
  for (const [i, c] of newCategories.entries()) have.set(c.slug, (await M.MarketCategory.create({ ...c, order: after + i }))._id);
  const haveProducts = new Set((await M.Product.find({}, 'name').setOptions({ withDeleted: true }).lean()).map((p) => p.name));
  const newProducts = products.filter((p) => !haveProducts.has(p.name) && have.has(p.category));
  for (const p of newProducts) await M.Product.create({ ...p, category: have.get(p.category), createdBy: by, updatedBy: by });
  return { categories: newCategories.length, products: newProducts.length };
}

/**
 * Creates one programme from seed data with its cohorts, lessons and assignments.
 * Shared by the full seed and `seed:sync`. Returns the cohorts that have a `key`.
 */
export async function insertProgramme({ cohorts: cohortRows, ...p }, { tutorId }) {
  const programme = await M.Programme.create(p);
  const cohorts = {};
  for (const c of cohortRows) {
    // Demo cohorts in the past/present start a set number of weeks before today, on a Monday.
    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
    const start = c.startWeeksAgo ? addDays(today, -((today.getUTCDay() + 6) % 7) - c.startWeeksAgo * 7) : new Date(c.start);
    const cohort = await M.Cohort.create({
      programme: programme._id,
      name: c.name || `${monthYear(start)} ${c.suffix || ''}`.trim(),
      startDate: start,
      endDate: addDays(start, p.durationWeeks * 7 - 1),
      schedule: c.schedule,
      location: 'North Wear Workshop, Kano',
      capacity: c.capacity,
      enrolledCount: c.enrolledCount,
      status: c.status || (c.enrolledCount >= c.capacity ? 'full' : 'open'),
      tutors: tutorId ? [tutorId] : [],
    });
    if (c.key) cohorts[c.key] = cohort;
  }
  const lessons = lessonsFor(p).map((l) => ({ ...l, programme: programme._id }));
  await M.Lesson.insertMany(lessons);
  await M.Assignment.insertMany(assignmentsFor(p).map((a) => ({ ...a, programme: programme._id })));
  return { programme, cohorts, lessons: lessons.length };
}

export async function seed({ silent = false } = {}) {
  const log = (...a) => !silent && console.log(...a);

  await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({}).setOptions({ withDeleted: true })));
  log('· Cleared existing data');

  /* Users */
  const users = {};
  for (const p of people) {
    const u = new M.User({ name: p.name, email: p.email, phone: p.phone, roles: p.roles, emailVerified: true });
    await u.setPassword(DEMO_PASSWORD);
    users[p.key] = await u.save();
  }
  const staffDocs = await M.Staff.create([
    { user: users.admin._id, title: 'Head of Atelier', skills: ['Bespoke', 'Fittings'], availability: [1, 2, 3, 4, 6].map((day) => ({ day, start: '10:00', end: '16:00' })) },
    { user: users.tutor._id, title: 'Master Tailor & Lead Tutor', skills: ['Babban riga', 'Pattern cutting', 'Teaching'], availability: [1, 3, 5].map((day) => ({ day, start: '09:00', end: '13:00' })) },
    { user: users.staff._id, title: 'Client Stylist', skills: ['Measurements', 'Consultations'], availability: [1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '09:00', end: '18:00' })) },
  ]);
  log(`· ${people.length} users and 3 staff profiles`);

  /* Catalogue */
  const fabrics = await M.Fabric.insertMany(fabricRows.map((f) => new M.Fabric(f)));
  const fabricByName = Object.fromEntries(fabrics.map((f) => [f.name, f]));

  const styleDocs = await M.Style.insertMany(
    styleRows.map(({ fabrics: names, ...s }) => {
      const allowed = names.map((n) => fabricByName[n]?._id).filter(Boolean);
      return new M.Style({ ...s, allowedFabrics: allowed, defaultFabric: allowed[0] });
    })
  );
  const styleByName = Object.fromEntries(styleDocs.map((s) => [s.name, s]));

  await M.Collection.insertMany(
    collectionRows.map((c, i) => new M.Collection({ ...c, order: i, styles: c.styles.map((n) => styleByName[n]._id) }))
  );
  // Try-on garment images: a default per style, plus a few fabric-specific ones.
  const assets = [];
  for (const style of styleDocs) {
    const a = tryOnAssets[style.name];
    if (!a || !style.tryOnEnabled) continue;
    assets.push({ style: style._id, fabric: null, garmentImageUrl: a.url, category: a.category, isDefault: true });
    for (const x of a.extra || []) {
      const fabric = style.allowedFabrics[x.fabricIndex];
      if (fabric) assets.push({ style: style._id, fabric, garmentImageUrl: x.url, category: a.category, isDefault: false });
    }
  }
  await M.TryOnAsset.insertMany(assets);
  log(`· ${fabrics.length} fabrics, ${styleDocs.length} styles, ${collectionRows.length} collections, ${assets.length} try-on garments`);

  /* Market */
  const market = await insertMarket({ by: users.staff._id });
  log(`· Market: ${market.categories} categories, ${market.products} products`);

  /* Academy */
  let lessonCount = 0;
  const keyedCohorts = {};
  const programmeByKey = {};
  for (const row of programmeRows) {
    const { programme, cohorts, lessons } = await insertProgramme(row, { tutorId: users.tutor._id });
    // The demo students' progress hangs off the first programme at each level (the apprenticeship is also "beginner").
    const key = { beginner: 'foundations', intermediate: 'masterclass', advanced: 'diploma' }[row.level];
    programmeByKey[key] ??= programme;
    Object.assign(keyedCohorts, cohorts);
    lessonCount += lessons;
  }
  log(`· ${programmeRows.length} programmes with cohorts, ${lessonCount} lessons and assignments`);
  const ac = await seedAcademyProgress({ M, users, password: DEMO_PASSWORD, cohorts: keyedCohorts, programmes: programmeByKey, tutor: users.tutor });
  log(`· A live cohort with ${ac.students} students and ${ac.sessions} sessions of attendance; certificates ${ac.certificates.join(', ')}`);

  /* Careers + content */
  await M.Job.insertMany(jobRows.map((j) => new M.Job({ ...j, closesAt: addDays(Date.now(), 45) })));
  await M.Testimonial.insertMany(testimonials);
  await M.FAQ.insertMany([...faqs, ...moreFaqs].map((f, i) => ({ ...f, order: i + 1 })));
  await M.Setting.insertMany(settings);
  for (const p of posts) await new M.BlogPost({ ...p, published: true, author: users.admin._id }).save();
  await M.ContactMessage.collection.insertMany(contactMessages.map((m) => ({ ...m, updatedAt: m.createdAt })));
  log(`· ${jobRows.length} jobs, testimonials, ${faqs.length + moreFaqs.length} FAQs, ${posts.length} journal stories, ${contactMessages.length} contact messages and settings`);

  /* Commerce */
  const c = await seedCommerce({ users, styleByName, staffDocs });
  log(`· ${c.profiles} measurement profiles, ${c.orders} orders across every stage, ${c.reviews} reviews, 2 appointments`);

  /* Recruitment pipeline (after commerce so the interview never clashes with a fitting) */
  const cp = await seedCareersProgress({ M, users, password: DEMO_PASSWORD, staffDocs });
  log(`· ${cp.applications} job applications across every stage (${cp.verified} Verified Graduate) and an interview booked`);

  log('\nDemo accounts (password for all: ' + DEMO_PASSWORD + ')');
  people.forEach((p) => log(`  ${p.roles.join(', ').padEnd(28)} ${p.email}`));
  logger.info('Seed complete');
}

// Run directly: `node src/seed/index.js`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (env.isProd && !process.argv.includes('--force')) {
    console.error('Refusing to seed in production without --force.');
    process.exit(1);
  }
  connectDB()
    .then(() => seed())
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error(err);
      await disconnectDB();
      process.exit(1);
    });
}
