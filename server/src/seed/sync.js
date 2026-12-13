/**
 * Brings an existing database up to date with the seed data WITHOUT wiping it.
 *
 *   npm run seed:sync              shows what would change, changes nothing
 *   npm run seed:sync -- --apply   makes the changes
 *
 * What it does, and only this:
 *   - adds seed rows that are missing (matched by name, slug, question, title, key)
 *   - retires seed rows the seed no longer has (soft delete, so they can be restored)
 *   - refreshes seed text that was corrected since it was first loaded (REVISIONS below)
 *   - adds the demo recruitment pipeline if there are no applications yet
 * It never deletes, never touches orders, payments, accounts or settings you've
 * edited, and is safe to run again: a second run finds nothing to do.
 */
import { fileURLToPath } from 'node:url';
import env from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import * as M from '../models/index.js';
import { fabrics as fabricRows } from './data/fabrics.js';
import { styles as styleRows, collections as collectionRows } from './data/styles.js';
import { tryOnAssets } from './data/tryonAssets.js';
import { programmes as programmeRows } from './data/academy.js';
import { jobs as jobRows } from './data/careers.js';
import { testimonials, faqs, settings } from './data/content.js';
import { posts, moreFaqs, contactMessages } from './data/journal.js';
import { seedCareersProgress } from './data/careersProgress.js';
import { insertMarket, insertProgramme } from './index.js';
import { categories as marketCategoryRows, products as productRows } from './data/market.js';

/** Seed rows that have been removed from the seed. Apprentices now enrol (and pay) through the Academy. */
const RETIRED_JOBS = ['apprentice-tailor-2027-intake'];

/** Seed text corrected after release: these fields are reset to the seed's wording. */
const REVISIONS = {
  posts: ['Meet the class of January: eight weeks from first stitch to first kaftan'],
  faqs: ['How does the apprenticeship work?'],
};

const SEED_EMAILS = { admin: env.SEED_ADMIN_EMAIL, tutor: 'tutor@northwear.test', staff: 'staff@northwear.test', amina: 'amina@northwear.test', ibrahim: 'ibrahim@northwear.test', zainab: 'zainab@northwear.test' };
const PIPELINE_EMAILS = ['kabiru.sule@example.com', 'hadiza.umar@example.com', 'bashir.aliyu@example.com', 'maryam.isa@example.com', 'nafisa.bala@example.com', 'yahaya.danladi@example.com'];

const names = (rows, key = 'name') => new Set(rows.map((r) => r[key]));

export async function syncSeed({ apply = false, log = console.log } = {}) {
  const plan = [];
  const step = async (label, fn) => {
    plan.push(label);
    log(`${apply ? '✓' : '·'} ${label}`);
    if (apply) await fn();
  };

  /* People the demo content hangs off. Sync never creates accounts for them. */
  const users = {};
  for (const [key, email] of Object.entries(SEED_EMAILS)) users[key] = email ? await M.User.findOne({ email: email.toLowerCase() }) : null;
  const tutorId = users.tutor?._id;

  /* Catalogue */
  const haveFabrics = names(await M.Fabric.find({}, 'name').setOptions({ withDeleted: true }).lean());
  const newFabrics = fabricRows.filter((f) => !haveFabrics.has(f.name));
  if (newFabrics.length) await step(`Add ${newFabrics.length} fabric(s): ${newFabrics.map((f) => f.name).join(', ')}`, () => M.Fabric.insertMany(newFabrics));

  const fabricByName = async () => Object.fromEntries((await M.Fabric.find({}, 'name').lean()).map((f) => [f.name, f]));
  const haveStyles = names(await M.Style.find({}, 'name').setOptions({ withDeleted: true }).lean());

  // Offer the fabrics just added on the styles that already exist and list them in the seed.
  // Only this run's new fabrics are linked, so a fabric someone took off a style stays off.
  const addedNames = new Set(newFabrics.map((f) => f.name));
  const links = styleRows
    .filter((s) => haveStyles.has(s.name))
    .map((s) => ({ name: s.name, fabrics: s.fabrics.filter((n) => addedNames.has(n)) }))
    .filter((l) => l.fabrics.length);
  for (const l of links) {
    await step(`Offer ${l.fabrics.join(', ')} on "${l.name}"`, async () => {
      const byName = await fabricByName();
      const ids = l.fabrics.map((n) => byName[n]?._id).filter(Boolean);
      await M.Style.updateOne({ name: l.name }, { $addToSet: { allowedFabrics: { $each: ids } } });
    });
  }
  const newStyles = styleRows.filter((s) => !haveStyles.has(s.name));
  if (newStyles.length) {
    await step(`Add ${newStyles.length} style(s) with their try-on garments: ${newStyles.map((s) => s.name).join(', ')}`, async () => {
      const byName = await fabricByName();
      for (const { fabrics: fabricNames, ...row } of newStyles) {
        const allowed = fabricNames.map((n) => byName[n]?._id).filter(Boolean);
        const style = await M.Style.create({ ...row, allowedFabrics: allowed, defaultFabric: allowed[0] });
        const a = tryOnAssets[style.name];
        if (!a || !style.tryOnEnabled) continue;
        await M.TryOnAsset.create({ style: style._id, fabric: null, garmentImageUrl: a.url, category: a.category, isDefault: true });
        for (const x of a.extra || []) {
          const fabric = style.allowedFabrics[x.fabricIndex];
          if (fabric) await M.TryOnAsset.create({ style: style._id, fabric, garmentImageUrl: x.url, category: a.category, isDefault: false });
        }
      }
    });
  }

  const haveCollections = names(await M.Collection.find({}, 'name').setOptions({ withDeleted: true }).lean());
  const newCollections = collectionRows.filter((c) => !haveCollections.has(c.name));
  if (newCollections.length) {
    await step(`Add ${newCollections.length} collection(s): ${newCollections.map((c) => c.name).join(', ')}`, async () => {
      const styleByName = Object.fromEntries((await M.Style.find({}, 'name').lean()).map((s) => [s.name, s._id]));
      const order = await M.Collection.countDocuments({});
      await M.Collection.insertMany(newCollections.map((c, i) => ({ ...c, order: order + i, styles: c.styles.map((n) => styleByName[n]).filter(Boolean) })));
    });
  }

  /* Market */
  const haveMarketCategories = names(await M.MarketCategory.find({}, 'slug').setOptions({ withDeleted: true }).lean(), 'slug');
  const haveProducts = names(await M.Product.find({}, 'name').setOptions({ withDeleted: true }).lean());
  const newMarketCategories = marketCategoryRows.filter((c) => !haveMarketCategories.has(c.slug));
  const newProducts = productRows.filter((p) => !haveProducts.has(p.name));
  if (newMarketCategories.length || newProducts.length) {
    await step(`Add the Market: ${newMarketCategories.length} categor${newMarketCategories.length === 1 ? 'y' : 'ies'} and ${newProducts.length} product(s)`, () => insertMarket({ by: users.staff?._id || users.admin?._id }));
  }

  /* Academy */
  const haveProgrammes = names(await M.Programme.find({}, 'title').setOptions({ withDeleted: true }).lean(), 'title');
  for (const row of programmeRows.filter((p) => !haveProgrammes.has(p.title))) {
    await step(`Add programme "${row.title}" with ${row.cohorts.length} cohort(s), lessons and assignments`, () => insertProgramme(row, { tutorId }));
  }

  /* Careers */
  for (const slug of RETIRED_JOBS) {
    const job = await M.Job.findOne({ slug });
    if (job) await step(`Close and archive the job "${job.title}" (it can be restored)`, () => M.Job.updateOne({ _id: job._id }, { $set: { open: false, deletedAt: new Date() } }));
  }
  const haveJobs = names(await M.Job.find({}, 'title').setOptions({ withDeleted: true }).lean(), 'title');
  const newJobs = jobRows.filter((j) => !haveJobs.has(j.title));
  if (newJobs.length) {
    await step(`Add ${newJobs.length} job(s): ${newJobs.map((j) => j.title).join(', ')}`, () =>
      M.Job.insertMany(newJobs.map((j) => new M.Job({ ...j, closesAt: new Date(Date.now() + 45 * 86_400_000) })))
    );
  }

  /* Content */
  const haveTestimonials = names(await M.Testimonial.find({}, 'name').lean());
  const newTestimonials = testimonials.filter((t) => !haveTestimonials.has(t.name));
  if (newTestimonials.length) await step(`Add ${newTestimonials.length} testimonial(s)`, () => M.Testimonial.insertMany(newTestimonials));

  const allFaqs = [...faqs, ...moreFaqs];
  const faqDocs = await M.FAQ.find({}, 'question answer order').lean();
  const haveQuestions = names(faqDocs, 'question');
  const newFaqs = allFaqs.filter((f) => !haveQuestions.has(f.question));
  if (newFaqs.length) {
    await step(`Add ${newFaqs.length} FAQ(s): ${newFaqs.map((f) => `"${f.question}"`).join(', ')}`, async () => {
      const last = Math.max(0, ...faqDocs.map((f) => f.order || 0));
      await M.FAQ.insertMany(newFaqs.map((f, i) => ({ ...f, order: last + i + 1 })));
    });
  }
  for (const question of REVISIONS.faqs) {
    const want = allFaqs.find((f) => f.question === question);
    const have = faqDocs.find((f) => f.question === question);
    if (want && have && have.answer !== want.answer) await step(`Update the answer to "${question}"`, () => M.FAQ.updateOne({ _id: have._id }, { $set: { answer: want.answer } }));
  }

  const postDocs = await M.BlogPost.find({}, 'title excerpt body').setOptions({ withDeleted: true }).lean();
  const havePosts = names(postDocs, 'title');
  const newPosts = posts.filter((p) => !havePosts.has(p.title));
  if (newPosts.length) {
    await step(`Add ${newPosts.length} journal stor${newPosts.length === 1 ? 'y' : 'ies'}`, async () => {
      for (const p of newPosts) await new M.BlogPost({ ...p, published: true, author: users.admin?._id }).save();
    });
  }
  for (const title of REVISIONS.posts) {
    const want = posts.find((p) => p.title === title);
    const have = postDocs.find((p) => p.title === title);
    if (want && have && (have.body !== want.body || have.excerpt !== want.excerpt)) {
      await step(`Update the wording of the journal story "${title}"`, () => M.BlogPost.updateOne({ _id: have._id }, { $set: { body: want.body, excerpt: want.excerpt } }).setOptions({ withDeleted: true }));
    }
  }

  const haveSettings = names(await M.Setting.find({}, 'key').lean(), 'key');
  const newSettings = settings.filter((s) => !haveSettings.has(s.key));
  if (newSettings.length) await step(`Add setting(s) with their defaults: ${newSettings.map((s) => s.key).join(', ')}`, () => M.Setting.insertMany(newSettings));

  const messages = await M.ContactMessage.find({}, 'email').lean();
  const haveSenders = names(messages, 'email');
  const newMessages = contactMessages.filter((m) => !haveSenders.has(m.email));
  if (newMessages.length) {
    await step(`Add ${newMessages.length} demo message(s) to the inbox`, () => M.ContactMessage.collection.insertMany(newMessages.map((m) => ({ ...m, updatedAt: m.createdAt }))));
  }

  /* Demo recruitment pipeline: only into an empty pipeline, so real applications are never mixed with it. */
  const applications = await M.Application.countDocuments({});
  const pipelinePeople = await M.User.countDocuments({ email: { $in: PIPELINE_EMAILS } });
  const missing = Object.entries(users).filter(([, u]) => !u).map(([k]) => k);
  if (applications === 0 && pipelinePeople === 0) {
    if (missing.length) log(`  Skipped the demo applications: the seed account(s) ${missing.join(', ')} aren't in this database.`);
    else if (!env.SEED_ADMIN_PASSWORD) log('  Skipped the demo applications: SEED_ADMIN_PASSWORD is not set (their accounts need a password).');
    else {
      await step(`Add the demo recruitment pipeline (${PIPELINE_EMAILS.length} applicant accounts, applications at every stage, one interview)`, async () => {
        const staff = await M.Staff.find({ user: { $in: [users.admin._id, users.tutor._id, users.staff._id] } }).lean();
        const byUser = (u) => staff.find((s) => String(s.user) === String(u._id));
        const staffDocs = [byUser(users.admin), byUser(users.tutor), byUser(users.staff)];
        if (!staffDocs[1]) throw new Error('The tutor has no staff profile, so the demo interview has no one to run it.');
        await seedCareersProgress({ M, users, password: env.SEED_ADMIN_PASSWORD, staffDocs });
      });
    }
  }

  if (!plan.length) log('Everything is already in sync with the seed data.');
  else if (!apply) log(`\n${plan.length} change(s) planned. Nothing was changed: run again with --apply to make them.`);
  return plan;
}

// Run directly: `node src/seed/sync.js [--apply]`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apply = process.argv.includes('--apply');
  connectDB()
    .then(() => syncSeed({ apply }))
    .then(() => disconnectDB())
    .then(() => process.exit(0))
    .catch(async (err) => {
      console.error(err);
      await disconnectDB();
      process.exit(1);
    });
}
