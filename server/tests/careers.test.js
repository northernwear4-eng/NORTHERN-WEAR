import crypto from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { User, Job, Application, Appointment, Staff, Setting, Certificate } from '../src/models/index.js';
import { outbox } from '../src/services/email/mailer.js';
import { clearSettingsCache } from '../src/services/settings.js';
import { sameName } from '../src/services/careers/graduate.js';
import { startDb, stopDb, clearDb } from './setup.js';

const app = createApp();
const DAY = 86_400_000;
const HOURS = [1, 2, 3, 4].map((day) => ({ day, open: '09:00', close: '18:00' })).concat([{ day: 5, open: '14:30', close: '18:00' }, { day: 6, open: '10:00', close: '16:00' }]);

let photo;
let admin;
let job;

beforeAll(async () => {
  await startDb();
  photo = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#7a5c3e' } }).jpeg().toBuffer();
});
afterAll(stopDb);

async function account(roles = ['customer'], name = 'Kabiru Sule') {
  const email = `u${crypto.randomUUID().slice(0, 8)}@example.com`;
  const u = new User({ name, email, roles, emailVerified: true, phone: '+2348031112233' });
  await u.setPassword('needle-and-thread');
  await u.save();
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password: 'needle-and-thread' }).expect(200);
  return { agent, user: u, auth: { Authorization: `Bearer ${res.body.data.accessToken}` } };
}

/** Uploads n portfolio photos with this agent (signed in or not) and returns their ids. */
async function uploadPhotos(agent, n = 3, auth = {}) {
  const ids = [];
  for (let i = 0; i < n; i++) {
    const sig = await agent.post('/api/v1/careers/uploads/signature').set(auth).expect(200);
    const res = await agent.post(sig.body.data.uploadUrl).field('token', sig.body.data.fields.token).attach('file', photo, `work-${i}.jpg`).expect(201);
    ids.push(res.body.data.publicId);
  }
  return ids;
}

const detailsFor = (name = 'Kabiru Sule') => ({
  name,
  email: 'kabiru@example.com',
  phone: '08031112233',
  location: 'Kano',
  yearsExperience: 12,
  coverNote: 'I have cut babban riga for twelve years and ran my own shop on Zoo Road.',
});

/** Uploads 3 photos then applies; `applyAs(me).expect(201)` reads like a supertest call. */
function applyAs(who, { slug = job.slug, certNo, name, cv } = {}) {
  return {
    async expect(status) {
      const ids = await uploadPhotos(who.agent, 3, who.auth);
      return who.agent
        .post('/api/v1/careers/applications')
        .set(who.auth)
        .send({ job: slug, details: detailsFor(name || who.user.name), portfolio: ids.map((publicId) => ({ publicId, caption: 'Finished robe' })), skills: ['Pattern cutting'], certNo, cv })
        .expect(status);
    },
  };
}

/** A certificate as the academy would issue it (only the fields the check reads). */
const certificate = (user, { certNo = 'NWA-2026-0001', status = 'valid', name = 'Amina Yusuf' } = {}) =>
  Certificate.create({
    certNo,
    user: user._id,
    enrollment: new mongoose.Types.ObjectId(),
    programme: new mongoose.Types.ObjectId(),
    cohort: new mongoose.Types.ObjectId(),
    grade: 'Distinction',
    status,
    snapshot: { name, programme: 'Foundations of Tailoring', cohort: 'July 2026' },
  });

beforeEach(async () => {
  await clearDb();
  clearSettingsCache();
  outbox.length = 0;
  admin = await account(['admin'], 'Head of Atelier');
  job = await Job.create({ title: 'Master Tailor', department: 'Workshop', type: 'full_time', location: 'Kano', summary: 'Cut and finish grand robes.', skills: ['Pattern cutting'] });
  await Setting.create({ key: 'hours', value: HOURS });
});

/* ───────────────────────── Pure ───────────────────────── */

test('names match across order, case, accents and a missing middle name', () => {
  expect(sameName('Amina Yusuf', 'yusuf amina')).toBe(true);
  expect(sameName('Amina Bello Yusuf', 'Amina Yusuf')).toBe(true);
  expect(sameName('Amina Yusuf', 'Amina Sani')).toBe(false);
  expect(sameName('Amina Yusuf', '')).toBe(false);
});

/* ───────────────────────── Public ───────────────────────── */

describe('jobs', () => {
  test('lists open roles with filters and facets; closed and past-deadline roles are hidden', async () => {
    await Job.create([
      { title: 'Hand Embroiderer', department: 'Embroidery', type: 'contract', location: 'Kano', summary: 'Chest panels and caps.' },
      { title: 'Old Role', department: 'Workshop', type: 'full_time', location: 'Kano', summary: 'Gone.', open: false },
      { title: 'Expired Role', department: 'Workshop', type: 'full_time', location: 'Kano', summary: 'Gone.', closesAt: new Date(Date.now() - DAY) },
    ]);
    const all = await request(app).get('/api/v1/careers/jobs').expect(200);
    expect(all.body.data.jobs.map((j) => j.title).sort()).toEqual(['Hand Embroiderer', 'Master Tailor']);
    expect(all.body.data.facets.department).toEqual(expect.arrayContaining([{ value: 'Workshop', count: 1 }, { value: 'Embroidery', count: 1 }]));

    const filtered = await request(app).get('/api/v1/careers/jobs?type=contract').expect(200);
    expect(filtered.body.data.jobs.map((j) => j.title)).toEqual(['Hand Embroiderer']);
    // Facets still count every open role, so a filter never shows 0 for itself.
    expect(filtered.body.data.total).toBe(2);
    const q = await request(app).get('/api/v1/careers/jobs?q=cutting').expect(200);
    expect(q.body.data.jobs.map((j) => j.title)).toEqual(['Master Tailor']);

    const one = await request(app).get(`/api/v1/careers/jobs/${job.slug}`).expect(200);
    expect(one.body.data).toMatchObject({ title: 'Master Tailor', open: true, typeLabel: 'Full-time', mine: null });
    await request(app).get('/api/v1/careers/jobs/nope').expect(404);
  });
});

describe('applying', () => {
  test('photos uploaded before sign-in are accepted after it; the account gets the applicant role and an email', async () => {
    const guest = request.agent(app);
    const ids = await uploadPhotos(guest, 3);
    expect(ids[0]).toMatch(/^careers\/g_/);

    const u = new User({ name: 'Hadiza Umar', email: 'hadiza@example.com', roles: ['customer'], emailVerified: true });
    await u.setPassword('needle-and-thread');
    await u.save();
    const login = await guest.post('/api/v1/auth/login').send({ email: 'hadiza@example.com', password: 'needle-and-thread' }).expect(200);
    const auth = { Authorization: `Bearer ${login.body.data.accessToken}` };

    const res = await guest
      .post('/api/v1/careers/applications')
      .set(auth)
      .send({ job: job.slug, details: detailsFor('Hadiza Umar'), portfolio: ids.map((publicId) => ({ publicId })), skills: ['Hand embroidery', 'Hand embroidery'] })
      .expect(201);
    expect(res.body.data.verifiedGraduate).toBe(false);

    const a = await Application.findById(res.body.data.id).lean();
    expect(a).toMatchObject({ status: 'applied', skills: ['Hand embroidery'], location: 'Kano' });
    expect(a.portfolioImages).toHaveLength(3);
    expect(a.stageHistory.map((h) => h.status)).toEqual(['applied']);
    expect((await User.findById(u._id)).roles).toContain('applicant');
    // Her account had no phone: the one on the application is how we'll call her, so it's kept.
    expect((await User.findById(u._id)).phone).toBe(a.phone);
    const me = await guest.get('/api/v1/auth/me').set(auth).expect(200);
    expect(me.body.data.user).toMatchObject({ roles: ['customer', 'applicant'], hasShopped: false });
    expect(outbox.find((m) => m.templateName === 'applicationReceived').data).toMatchObject({ job: 'Master Tailor', talentPool: false });

    // The job page now knows they've applied.
    const page = await guest.get(`/api/v1/careers/jobs/${job.slug}`).set(auth).expect(200);
    expect(page.body.data.mine).toMatchObject({ status: 'applied' });
  });

  test('needs 3 photos, refuses someone else’s uploads, and refuses a second application', async () => {
    const me = await account();
    const other = await account();
    const theirs = await uploadPhotos(other.agent, 3, other.auth);
    const mine = await uploadPhotos(me.agent, 3, me.auth);
    const send = (portfolio) => me.agent.post('/api/v1/careers/applications').set(me.auth).send({ job: job.slug, details: detailsFor(), portfolio: portfolio.map((publicId) => ({ publicId })), skills: ['Fittings'] });

    const few = await send(mine.slice(0, 2)).expect(422);
    expect(few.body.error.fields.portfolio).toMatch(/at least 3/);
    await send([...mine.slice(0, 2), theirs[0]]).expect(400);
    await send(mine.slice(0, 2).concat(['careers/u_' + me.user._id + '/never-uploaded'])).expect(400);
    await send(mine).expect(201);
    const again = await send(mine).expect(409);
    expect(again.body.error.code).toBe('ALREADY_APPLIED');
  });

  test('a closed role refuses applications but the talent pool takes them (once at a time)', async () => {
    const me = await account();
    await Job.updateOne({ _id: job._id }, { closesAt: new Date(Date.now() - 60_000) });
    const closed = await applyAs(me).expect(409);
    expect(closed.body.error.code).toBe('JOB_CLOSED');

    await applyAs(me, { slug: 'talent-pool' }).expect(201);
    expect(outbox.find((m) => m.templateName === 'applicationReceived').data.talentPool).toBe(true);
    const twice = await applyAs(me, { slug: 'talent-pool' }).expect(409);
    expect(twice.body.error.message).toMatch(/already in the talent pool/);
  });
});

describe('Verified Graduate', () => {
  test('their own certificate, or one in their name, earns the badge, which the ATS shows', async () => {
    const amina = await account(['customer', 'student'], 'Amina Yusuf');
    await certificate(amina.user);
    const check = await amina.agent.post('/api/v1/careers/certificate-check').set(amina.auth).send({ certNo: 'nwa-2026-0001' }).expect(200);
    expect(check.body.data).toMatchObject({ state: 'verified', summary: { programme: 'Foundations of Tailoring', grade: 'Distinction' } });

    const res = await applyAs(amina, { certNo: 'NWA-2026-0001' }).expect(201);
    expect(res.body.data.verifiedGraduate).toBe(true);

    // A different account, but the certificate is in their name (e.g. they studied with a family member's email).
    const sameName = await account(['customer'], 'Yusuf Amina');
    const res2 = await applyAs(sameName, { certNo: 'NWA-2026-0001', name: 'Amina Yusuf' }).expect(201);
    expect(res2.body.data.verifiedGraduate).toBe(true);

    const board = await admin.agent.get('/api/v1/admin/careers/board').set(admin.auth).expect(200);
    expect(board.body.data.every((c) => c.verifiedGraduate && !c.flagged)).toBe(true);
    const detail = await admin.agent.get(`/api/v1/admin/careers/applications/${res.body.data.id}`).set(admin.auth).expect(200);
    expect(detail.body.data.certificate).toMatchObject({ certNo: 'NWA-2026-0001', verified: true, status: 'valid', name: 'Amina Yusuf' });
    const onlyVerified = await admin.agent.get('/api/v1/admin/careers/board?verified=false').set(admin.auth).expect(200);
    expect(onlyVerified.body.data).toHaveLength(2);
  });

  test('a revoked certificate or someone else’s is flagged for the team instead', async () => {
    const owner = await account(['customer'], 'Amina Yusuf');
    await certificate(owner.user);
    await certificate(owner.user, { certNo: 'NWA-2026-0004', status: 'revoked', name: 'Sadiq Aliyu' });

    const stranger = await account(['customer'], 'Bashir Aliyu');
    const check = await stranger.agent.post('/api/v1/careers/certificate-check').set(stranger.auth).send({ certNo: 'NWA-2026-0001' }).expect(200);
    expect(check.body.data.state).toBe('other_person');
    const a = await applyAs(stranger, { certNo: 'NWA-2026-0001' }).expect(201);
    expect(a.body.data).toMatchObject({ verifiedGraduate: false, certificate: { state: 'other_person' } });

    const sadiq = await account(['customer'], 'Sadiq Aliyu');
    const b = await applyAs(sadiq, { certNo: 'NWA-2026-0004' }).expect(201);
    expect(b.body.data.certificate.state).toBe('revoked');

    const missing = await sadiq.agent.post('/api/v1/careers/certificate-check').send({ certNo: 'NWA-2026-0999' }).expect(200);
    expect(missing.body.data).toMatchObject({ state: 'not_found', summary: null });

    const board = await admin.agent.get('/api/v1/admin/careers/board').set(admin.auth).expect(200);
    expect(board.body.data.map((c) => [c.verifiedGraduate, c.flagged])).toEqual([[false, true], [false, true]]);
    const detail = await admin.agent.get(`/api/v1/admin/careers/applications/${a.body.data.id}`).set(admin.auth).expect(200);
    expect(detail.body.data.certificate.note).toMatch(/issued to “Amina Yusuf”/);
  });
});

describe('CVs', () => {
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF');

  test('PDF only; the applicant and admins can open it, nobody else', async () => {
    const me = await account();
    await me.agent.post('/api/v1/careers/cv').set(me.auth).attach('file', photo, 'cv.pdf').expect(400);
    const up = await me.agent.post('/api/v1/careers/cv').set(me.auth).attach('file', pdf, 'Kabiru CV.pdf').expect(201);
    expect(up.body.data.name).toBe('Kabiru CV.pdf');

    const res = await applyAs(me, { cv: up.body.data.publicId }).expect(201);
    const id = res.body.data.id;
    const read = (who) => who.agent.get(`/api/v1/careers/applications/${id}/cv`).set(who.auth).buffer(true).parse((r, cb) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect((await read(me).expect(200)).body.subarray(0, 5).toString()).toBe('%PDF-');
    await read(admin).expect(200);
    await read(await account()).expect(404);

    // Someone else's CV can't be attached to your application.
    const thief = await account();
    await applyAs(thief, { cv: up.body.data.publicId }).expect(400);
  });
});

/* ───────────────────────── Admin ATS ───────────────────────── */

describe('pipeline', () => {
  test('moving a card records history and sends the (editable) stage email; Hired needs Mark hired', async () => {
    const me = await account();
    const { body } = await applyAs(me).expect(201);
    const id = body.data.id;
    const move = (status, notify = true) => admin.agent.post(`/api/v1/admin/careers/applications/${id}/status`).set(admin.auth).send({ status, notify });

    await admin.agent
      .put('/api/v1/admin/careers/stage-emails')
      .set(admin.auth)
      .send(Object.fromEntries(['shortlisted', 'practical_test', 'interview', 'offer', 'hired', 'rejected'].map((k) => [k, { subject: `${k} for {{job}}`, body: `Sannu {{firstName}}, about the {{job}} role.\n\nSecond paragraph.` }])))
      .expect(200);

    outbox.length = 0;
    const moved = await move('shortlisted').expect(200);
    expect(moved.body.data.history.map((h) => [h.status, h.emailed])).toEqual([['applied', false], ['shortlisted', true]]);
    const mail = outbox.find((m) => m.templateName === 'applicationStage');
    expect(mail.subject).toBe('shortlisted for Master Tailor');
    expect(mail.data.paragraphs).toEqual(['Sannu Kabiru, about the Master Tailor role.', 'Second paragraph.']);

    outbox.length = 0;
    await move('practical_test', false).expect(200);
    expect(outbox).toHaveLength(0);

    const hired = await move('hired').expect(400);
    expect(hired.body.error.message).toMatch(/Mark hired/);

    // Rating and notes stay internal.
    await admin.agent.patch(`/api/v1/admin/careers/applications/${id}`).set(admin.auth).send({ rating: 4, note: 'Neat collar work.' }).expect(200);
    const mine = await me.agent.get('/api/v1/careers/applications/mine').set(me.auth).expect(200);
    expect(mine.body.data[0]).toMatchObject({ status: 'practical_test', statusLabel: 'Practical test', tracker: { step: 2, rejected: false } });
    expect(mine.body.data[0].tracker.reached.shortlisted).toBeTruthy();
    expect(JSON.stringify(mine.body.data)).not.toMatch(/Neat collar|rating/);
  });

  test('scheduling an interview books the calendar, emails them and moves them along', async () => {
    const tutor = await account(['tutor', 'staff'], 'Malam Sani Garba');
    await Staff.create({ user: tutor.user._id, title: 'Lead Tutor', availability: [1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '09:00', end: '17:00' })) });
    const me = await account();
    const { body } = await applyAs(me).expect(201);

    const slots = await admin.agent.get('/api/v1/admin/careers/slots?type=interview&days=7').set(admin.auth).expect(200);
    const slot = slots.body.data.days.flatMap((d) => d.slots)[0];
    expect(slot).toBeTruthy();

    outbox.length = 0;
    const res = await admin.agent.post(`/api/v1/admin/careers/applications/${body.data.id}/appointments`).set(admin.auth).send({ type: 'interview', start: slot.start }).expect(201);
    expect(res.body.data.status).toBe('interview');
    expect(res.body.data.appointments[0]).toMatchObject({ type: 'interview', typeLabel: 'Interview', staff: { name: 'Malam Sani Garba' } });
    expect(res.body.data.notes[0].text).toMatch(/^Interview booked for/);
    expect(outbox.find((m) => m.templateName === 'appointmentConfirmed').data.url).toMatch(/\/account\/applications$/);
    const appt = await Appointment.findOne({ application: body.data.id }).lean();
    expect(appt.end - appt.start).toBe(45 * 60_000);

    // Same slot again: the only interviewer is busy.
    const clash = await admin.agent.post(`/api/v1/admin/careers/applications/${body.data.id}/appointments`).set(admin.auth).send({ type: 'interview', start: slot.start }).expect(409);
    expect(clash.body.error.code).toBe('SLOT_TAKEN');

    // The applicant sees it on their tracker.
    const mine = await me.agent.get('/api/v1/careers/applications/mine').set(me.auth).expect(200);
    expect(mine.body.data[0].upcoming[0]).toMatchObject({ type: 'interview' });

    // Customers can't book interview slots for themselves.
    await request(app).get('/api/v1/appointments/slots?type=interview').expect(422);
  });

  test('Mark hired creates the staff record and role, then appears on the team list', async () => {
    const me = await account();
    const { body } = await applyAs(me).expect(201);
    outbox.length = 0;
    const res = await admin.agent.post(`/api/v1/admin/careers/applications/${body.data.id}/hire`).set(admin.auth).send({ title: 'Master Tailor', skills: ['Babban riga'] }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'hired', staffId: expect.any(String) });
    expect(outbox.find((m) => m.templateName === 'applicationStage').data.stage).toBe('hired');

    const staff = await Staff.findById(res.body.data.staffId).lean();
    expect(staff).toMatchObject({ title: 'Master Tailor', active: true, skills: ['Babban riga'] });
    expect((await User.findById(me.user._id)).roles).toEqual(expect.arrayContaining(['staff', 'applicant']));

    await admin.agent.post(`/api/v1/admin/careers/applications/${body.data.id}/hire`).set(admin.auth).send({ title: 'Again' }).expect(409);
    await admin.agent.post(`/api/v1/admin/careers/applications/${body.data.id}/status`).set(admin.auth).send({ status: 'offer' }).expect(400);

    const team = await admin.agent.get('/api/v1/admin/careers/staff').set(admin.auth).expect(200);
    const member = team.body.data.find((s) => s.id === res.body.data.staffId);
    expect(member).toMatchObject({ name: 'Kabiru Sule', title: 'Master Tailor' });
    await admin.agent
      .put(`/api/v1/admin/careers/staff/${member.id}`)
      .set(admin.auth)
      .send({ title: 'Senior Tailor', skills: ['Babban riga'], active: true, availability: [{ day: 1, start: '09:00', end: '17:00' }] })
      .expect(200);
    expect((await Staff.findById(member.id).lean()).availability).toHaveLength(1);
  });

  test('jobs: admin CRUD, counts, and a role with applicants can only be closed', async () => {
    const created = await admin.agent
      .post('/api/v1/admin/careers/jobs')
      .set(admin.auth)
      .send({ title: 'Client Stylist', department: 'Front of House', type: 'full_time', location: 'Kano', summary: 'Help customers choose.', responsibilities: ['Measure'], closesAt: '2030-01-31' })
      .expect(201);
    expect(created.body.data.slug).toBe('client-stylist');
    await admin.agent.delete(`/api/v1/admin/careers/jobs/${created.body.data.id}`).set(admin.auth).expect(200);

    const me = await account();
    await applyAs(me).expect(201);
    const list = await admin.agent.get('/api/v1/admin/careers/jobs').set(admin.auth).expect(200);
    expect(list.body.data.jobs.find((j) => j.id === String(job._id)).applications).toEqual({ total: 1, active: 1, new: 1 });
    const del = await admin.agent.delete(`/api/v1/admin/careers/jobs/${job._id}`).set(admin.auth).expect(409);
    expect(del.body.error.message).toMatch(/Close it instead/);

    // Only admins see the ATS.
    await me.agent.get('/api/v1/admin/careers/board').set(me.auth).expect(403);
  });
});
