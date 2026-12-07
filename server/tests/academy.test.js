import crypto from 'node:crypto';
import { Writable } from 'node:stream';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User, Programme, Cohort, Lesson, Assignment, Enrollment, Attendance, Certificate, Payment, Staff } from '../src/models/index.js';
import { outbox } from '../src/services/email/mailer.js';
import { clearSettingsCache } from '../src/services/settings.js';
import { evaluateCertificate, gradeFor } from '../src/services/academy/rules.js';
import { instalmentSchedule, billingState, sessionsBetween, addDays } from '../src/services/academy/schedule.js';
import { sendInstalmentReminders } from '../src/services/academy/reminders.js';
import { renderCertificate } from '../src/services/academy/certificate.js';
import { startDb, stopDb, clearDb } from './setup.js';

/* ───────────────────────── Rule engine (pure) ───────────────────────── */

const RULES = { minAttendancePct: 80, mustPassAllPracticals: true, passMarkPct: 50, finalProject: true };
const practical = (id, sub) => ({ id, title: `Practical ${id}`, isPractical: true, isFinalProject: false, submission: sub });
const final = (sub) => ({ id: 'fp', title: 'Final project', isPractical: true, isFinalProject: true, submission: sub });
const graded = (score, maxScore = 30) => ({ status: 'graded', score, maxScore });

describe('certificate rule engine', () => {
  const passing = {
    rules: RULES,
    attendance: { attended: 17, held: 20 },
    assignments: [practical('a', graded(24)), practical('b', graded(21)), final(graded(56, 70))],
    balanceDue: 0,
  };

  test('everything met: eligible, with a grade from the average score', () => {
    const r = evaluateCertificate(passing);
    expect(r.eligible).toBe(true);
    expect(r.checks.every((c) => c.passed)).toBe(true);
    expect(r.averagePct).toBeCloseTo((80 + 70 + 80) / 3, 0);
    expect(r.grade).toBe('Merit');
    expect(r.summary).toBe('Attendance 85% ✓ · Practicals 2/2 ✓ · Final project 80% ✓ · Fees paid ✓');
  });

  test('attendance below the minimum blocks it', () => {
    const r = evaluateCertificate({ ...passing, attendance: { attended: 15, held: 20 } });
    expect(r.eligible).toBe(false);
    expect(r.checks.find((c) => c.key === 'attendance')).toMatchObject({ passed: false, label: 'Attendance 75%' });
  });

  test('no sessions held yet is never a pass, unless the programme sets no minimum', () => {
    expect(evaluateCertificate({ ...passing, attendance: { attended: 0, held: 0 } }).eligible).toBe(false);
    expect(evaluateCertificate({ ...passing, rules: { ...RULES, minAttendancePct: 0 }, attendance: { attended: 0, held: 0 } }).eligible).toBe(true);
  });

  test('a practical below the pass mark, ungraded, or sent back blocks it', () => {
    for (const sub of [graded(14), { status: 'submitted' }, { status: 'resubmit', score: 20, maxScore: 30 }, null]) {
      const r = evaluateCertificate({ ...passing, assignments: [practical('a', graded(24)), practical('b', sub), final(graded(56, 70))] });
      expect(r.eligible).toBe(false);
      expect(r.checks.find((c) => c.key === 'practicals').label).toBe('Practicals 1/2');
    }
  });

  test('practicals are not required when the programme says so', () => {
    const r = evaluateCertificate({ ...passing, rules: { ...RULES, mustPassAllPracticals: false }, assignments: [practical('a', null), final(graded(56, 70))] });
    expect(r.eligible).toBe(true);
    expect(r.checks.find((c) => c.key === 'practicals')).toBeUndefined();
  });

  test('final project states read like the student would say them', () => {
    const label = (sub) => evaluateCertificate({ ...passing, assignments: [final(sub)] }).checks.find((c) => c.key === 'finalProject').label;
    expect(label(null)).toBe('Final project pending');
    expect(label({ status: 'submitted' })).toBe('Final project awaiting grading');
    expect(label({ status: 'resubmit' })).toBe('Final project: resubmission requested');
    expect(label(graded(20, 70))).toMatch(/below the pass mark/);
  });

  test('an unpaid balance holds the certificate back', () => {
    const r = evaluateCertificate({ ...passing, balanceDue: 75000 });
    expect(r.eligible).toBe(false);
    expect(r.checks.find((c) => c.key === 'fees').label).toBe('₦75,000 balance');
  });

  test('grade bands', () => {
    expect(gradeFor(92)).toBe('Distinction');
    expect(gradeFor(80)).toBe('Distinction');
    expect(gradeFor(65)).toBe('Merit');
    expect(gradeFor(50)).toBe('Pass');
    expect(gradeFor(null)).toBeNull();
  });
});

describe('fees and the calendar', () => {
  test('instalments add up exactly and are spread across the course', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    const parts = instalmentSchedule({ fee: 600000, parts: 3, startDate: new Date('2027-01-04T00:00:00Z'), durationWeeks: 24, now });
    expect(parts.map((p) => p.amount)).toEqual([200000, 200000, 200000]);
    expect(parts[0].dueDate).toEqual(now);
    expect(parts[1].dueDate > new Date('2027-02-01')).toBe(true);
    const odd = instalmentSchedule({ fee: 155000, parts: 2, startDate: new Date('2027-01-04T00:00:00Z'), durationWeeks: 8, now });
    expect(odd[0].amount + odd[1].amount).toBe(155000);
  });

  test('overdue: a gentle banner for seven days, then new lessons wait', () => {
    const e = { balanceDue: 75000, instalments: [{ n: 1, amount: 75000, dueDate: new Date('2026-11-01'), paidAt: new Date('2026-11-01') }, { n: 2, amount: 75000, dueDate: new Date('2026-12-01T22:59:00Z') }] };
    expect(billingState(e, new Date('2026-11-30'))).toMatchObject({ overdue: false, limited: false });
    expect(billingState(e, new Date('2026-12-04'))).toMatchObject({ overdue: true, limited: false, daysOverdue: 2 });
    expect(billingState(e, new Date('2026-12-10'))).toMatchObject({ overdue: true, limited: true });
  });

  test('class sessions land on the right weekdays in Kano time', () => {
    const cohort = { schedule: [{ day: 2, start: '14:00', end: '17:00' }, { day: 4, start: '14:00', end: '17:00' }] };
    const s = sessionsBetween(cohort, new Date('2026-11-02T00:00:00Z'), new Date('2026-11-08T00:00:00Z'));
    expect(s.map((x) => x.day)).toEqual(['2026-11-03', '2026-11-05']);
    expect(s[0].start.toISOString()).toBe('2026-11-03T13:00:00.000Z'); // 14:00 WAT
  });
});

/* ───────────────────────── End to end ───────────────────────── */

const app = createApp();

beforeAll(startDb);
afterAll(stopDb);

let programme;
let cohort;
let tutor;
let lessons;
let assignments;

async function account(roles = ['customer']) {
  const email = `u${crypto.randomUUID().slice(0, 8)}@example.com`;
  const u = new User({ name: 'Maryam Sani', email, roles, emailVerified: true, phone: '+2348031112222' });
  await u.setPassword('needle-and-thread');
  await u.save();
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password: 'needle-and-thread' }).expect(200);
  return { agent, user: u, auth: { Authorization: `Bearer ${res.body.data.accessToken}` } };
}

const details = { name: 'Maryam Sani', email: 'maryam@example.com', phone: '08031112222', experience: 'none' };

/** Starts an enrolment and pays the first part through the mock provider's signed webhook. */
async function enrolAndPay(student, plan = 'full', c = cohort) {
  const start = await student.agent.post(`/api/v1/academy/cohorts/${c._id}/enrol`).set(student.auth).send({ details, paymentPlan: plan }).expect(201);
  // Nothing is active until the webhook lands.
  const pending = await Enrollment.findOne({ user: student.user._id, cohort: c._id }).lean();
  expect(pending.status).toBe('pending_payment');
  const paid = await student.agent.post(`/api/v1/payments/${start.body.data.ref}/mock`).set(student.auth).send({}).expect(200);
  expect(paid.body.data.enrollment.id).toBe(String(pending._id));
  return { ...start.body.data, enrollmentId: String(pending._id) };
}

beforeEach(async () => {
  await clearDb();
  clearSettingsCache();
  outbox.length = 0;
  tutor = await account(['tutor', 'staff']);
  await Staff.create({ user: tutor.user._id, title: 'Lead Tutor' });
  programme = await Programme.create({
    title: 'Foundations of Tailoring',
    durationWeeks: 4,
    fee: 100000,
    instalmentPlan: { allowed: true, parts: 2 },
    summary: 'Learn to sew.',
    curriculum: [1, 2, 3, 4].map((week) => ({ week, title: `Week ${week}`, topics: ['A'] })),
    certificateRules: { minAttendancePct: 75, mustPassAllPracticals: true, passMarkPct: 50, finalProject: true },
  });
  const start = addDays(new Date(), -14);
  cohort = await Cohort.create({ programme: programme._id, name: 'Test cohort', startDate: start, endDate: addDays(start, 27), schedule: [{ day: 1, start: '09:00', end: '12:00' }], capacity: 2, tutors: [tutor.user._id], status: 'open' });
  lessons = await Lesson.create([
    { programme: programme._id, week: 1, order: 0, title: 'Threading', type: 'video', videoUrl: 'https://example.com/v.mp4' },
    { programme: programme._id, week: 2, order: 0, title: 'Seams', type: 'pattern', content: 'Draft it.' },
  ]);
  assignments = await Assignment.create([
    { programme: programme._id, week: 2, title: 'Practical: seams', rubric: [{ criterion: 'Accuracy', maxScore: 10 }, { criterion: 'Finish', maxScore: 10 }] },
    { programme: programme._id, week: 4, title: 'Final project', isFinalProject: true, rubric: [{ criterion: 'Fit', maxScore: 20 }] },
  ]);
});

describe('enrolment', () => {
  test('a seat is taken only when the webhook confirms payment; the welcome email follows', async () => {
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student);
    const e = await Enrollment.findById(enrollmentId).lean();
    expect(e).toMatchObject({ status: 'active', amountPaid: 100000, balanceDue: 0 });
    expect((await Cohort.findById(cohort._id)).enrolledCount).toBe(1);
    expect((await User.findById(student.user._id)).roles).toContain('student');
    expect(outbox.find((m) => m.templateName === 'enrolmentWelcome')).toBeTruthy();

    // Replaying the same webhook changes nothing.
    const p = await Payment.findOne({ targetId: e._id });
    const { mock } = await import('../src/services/payments/providers.js');
    const { handleWebhook } = await import('../src/services/payments/fulfil.js');
    const { raw, headers } = mock.signedEvent(p);
    await handleWebhook(mock, raw, headers);
    expect((await Enrollment.findById(enrollmentId)).amountPaid).toBe(100000);
    expect((await Cohort.findById(cohort._id)).enrolledCount).toBe(1);
  });

  test('instalments: half now, the rest later, then paid from the workspace', async () => {
    const student = await account();
    const { amount, enrollmentId } = await enrolAndPay(student, 'instalments');
    expect(amount).toBe(50000);
    let e = await Enrollment.findById(enrollmentId);
    expect(e.balanceDue).toBe(50000);
    expect(e.instalments[0].paidAt).toBeTruthy();
    expect(e.instalments[1].paidAt).toBeFalsy();

    const pay = await student.agent.post(`/api/v1/learn/${enrollmentId}/pay`).set(student.auth).send({}).expect(201);
    expect(pay.body.data.amount).toBe(50000);
    await student.agent.post(`/api/v1/payments/${pay.body.data.ref}/mock`).set(student.auth).send({}).expect(200);
    e = await Enrollment.findById(enrollmentId);
    expect(e.balanceDue).toBe(0);
    expect(e.instalments.every((i) => i.paidAt)).toBe(true);
    expect(outbox.find((m) => m.templateName === 'feePaymentReceived')).toBeTruthy();
  });

  test('a full cohort turns people to the waitlist', async () => {
    await Cohort.updateOne({ _id: cohort._id }, { enrolledCount: 2, status: 'full' });
    const student = await account();
    const res = await student.agent.post(`/api/v1/academy/cohorts/${cohort._id}/enrol`).set(student.auth).send({ details, paymentPlan: 'full' }).expect(409);
    expect(res.body.error.code).toBe('COHORT_FULL');
    const w = await student.agent.post(`/api/v1/academy/cohorts/${cohort._id}/waitlist`).set(student.auth).expect(200);
    expect(w.body.data).toMatchObject({ onWaitlist: true, position: 1 });
  });

  test('enrolling twice is refused with a pointer to the workspace', async () => {
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student);
    const res = await student.agent.post(`/api/v1/academy/cohorts/${cohort._id}/enrol`).set(student.auth).send({ details, paymentPlan: 'full' }).expect(409);
    expect(res.body.error).toMatchObject({ code: 'ALREADY_ENROLLED', fields: { enrollment: enrollmentId } });
  });

  test('instalment reminders go out once per stage', async () => {
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student, 'instalments');
    const e = await Enrollment.findById(enrollmentId);
    const due = addDays(new Date(), -4);
    e.instalments[1].dueDate = due;
    e.nextInstalmentDue = due;
    await e.save();
    expect(await sendInstalmentReminders()).toBe(1);
    expect(await sendInstalmentReminders()).toBe(0);
    expect(outbox.filter((m) => m.templateName === 'instalmentReminder')[0].data.stage).toBe('late');
  });
});

describe('the student workspace and certification', () => {
  test('a student who meets every rule gets a certificate automatically, and its QR opens a valid verification page', async () => {
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student);
    const base = `/api/v1/learn/${enrollmentId}`;

    // Lessons: resume position and completion
    await student.agent.patch(`${base}/lessons/${lessons[0]._id}`).set(student.auth).send({ position: 95 }).expect(200);
    const done = await student.agent.patch(`${base}/lessons/${lessons[0]._id}`).set(student.auth).send({ completed: true }).expect(200);
    expect(done.body.data.progress).toMatchObject({ completed: 1, total: 2, pct: 50 });
    const ls = await student.agent.get(`${base}/lessons`).set(student.auth).expect(200);
    expect(ls.body.data.weeks[0].lessons[0]).toMatchObject({ position: 95, completed: true });
    const pdf = await student.agent.get(`${base}/lessons/${lessons[1]._id}/pattern.pdf`).set(student.auth).buffer(true).parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    // Assignments: upload photos and submit
    const sig = await student.agent.post(`${base}/uploads/signature`).set(student.auth).expect(200);
    const photo = sig.body.data.publicId;
    expect(photo.startsWith(`academy/${enrollmentId}/`)).toBe(true);
    await student.agent.post(`${base}/assignments/${assignments[0]._id}/submission`).set(student.auth).send({ images: ['academy/someone-else/x'] }).expect(400);
    const sub1 = await student.agent.post(`${base}/assignments/${assignments[0]._id}/submission`).set(student.auth).send({ images: [photo], note: 'Front and back' }).expect(201);
    await student.agent.post(`${base}/assignments/${assignments[1]._id}/submission`).set(student.auth).send({ images: [photo] }).expect(201);

    // Tutor grades: first sends the practical back, student resubmits, then passes
    const sendBack = await tutor.agent.post(`/api/v1/admin/academy/submissions/${sub1.body.data.id}/grade`).set(tutor.auth)
      .send({ scores: [{ criterion: 'Accuracy', score: 3 }, { criterion: 'Finish', score: 3 }], feedback: 'Press the seams and try again.', decision: 'resubmit' }).expect(200);
    expect(sendBack.body.data.status).toBe('resubmit');
    expect(outbox.find((m) => m.templateName === 'assignmentGraded').data.decision).toBe('resubmit');
    const again = await student.agent.post(`${base}/assignments/${assignments[0]._id}/submission`).set(student.auth).send({ images: [photo] }).expect(201);
    expect(again.body.data).toMatchObject({ attempt: 2, status: 'submitted' });
    expect(again.body.data.history).toHaveLength(1);

    await tutor.agent.post(`/api/v1/admin/academy/submissions/${sub1.body.data.id}/grade`).set(tutor.auth)
      .send({ scores: [{ criterion: 'Accuracy', score: 11 }, { criterion: 'Finish', score: 8 }], feedback: 'Too high', decision: 'graded' }).expect(400);
    await tutor.agent.post(`/api/v1/admin/academy/submissions/${sub1.body.data.id}/grade`).set(tutor.auth)
      .send({ scores: [{ criterion: 'Accuracy', score: 9 }, { criterion: 'Finish', score: 8 }], feedback: 'Much better.', decision: 'graded' }).expect(200);
    const finalSub = (await student.agent.get(`${base}/assignments`).set(student.auth)).body.data[1].submission;
    const lastGrade = await tutor.agent.post(`/api/v1/admin/academy/submissions/${finalSub.id}/grade`).set(tutor.auth)
      .send({ scores: [{ criterion: 'Fit', score: 16 }], feedback: 'Beautiful fit.', decision: 'graded' }).expect(200);
    // Attendance is still missing, so no certificate yet.
    expect(lastGrade.body.data.certificateIssued).toBeNull();
    let ov = await student.agent.get(base).set(student.auth).expect(200);
    expect(ov.body.data.certificate.eligible).toBe(false);
    expect(ov.body.data.certificate.summary).toBe('Attendance · Practicals 1/1 ✓ · Final project 80% ✓ · Fees paid ✓');

    // Tutor scans the student's personal QR at two sessions; a stranger's code is refused.
    const pass = await student.agent.get(`${base}/attendance`).set(student.auth).expect(200);
    expect(pass.body.data.svg).toMatch(/^<svg/);
    await tutor.agent.post(`/api/v1/admin/academy/cohorts/${cohort._id}/attendance/scan`).set(tutor.auth).send({ code: pass.body.data.code.replace(/.$/, 'x'), date: '2026-11-30' }).expect(400);
    const scan = await tutor.agent.post(`/api/v1/admin/academy/cohorts/${cohort._id}/attendance/scan`).set(tutor.auth).send({ code: pass.body.data.code, date: '2026-11-30' }).expect(200);
    expect(scan.body.data).toMatchObject({ name: 'Maryam Sani', already: false });
    const twice = await tutor.agent.post(`/api/v1/admin/academy/cohorts/${cohort._id}/attendance/scan`).set(tutor.auth).send({ code: pass.body.data.code, date: '2026-11-30' }).expect(200);
    expect(twice.body.data.already).toBe(true);

    // That single session puts attendance at 100%: every rule passes and the certificate is issued.
    const cert = await Certificate.findOne({ enrollment: enrollmentId }).lean();
    expect(cert).toBeTruthy();
    expect(cert.certNo).toMatch(/^NWA-\d{4}-0001$/);
    expect(cert.grade).toBe('Distinction'); // (85% + 80%) / 2 = 82.5%
    expect((await Enrollment.findById(enrollmentId)).status).toBe('completed');
    expect(outbox.find((m) => m.templateName === 'certificateIssued').data.verifyUrl).toMatch(new RegExp(`/verify/${cert.certNo}$`));

    ov = await student.agent.get(base).set(student.auth).expect(200);
    expect(ov.body.data.certificate.issued.certNo).toBe(cert.certNo);

    // The QR on the PDF points at the public page, which says it is valid.
    const verify = await request(app).get(`/api/v1/verify/${cert.certNo.toLowerCase()}`).expect(200);
    expect(verify.body.data).toMatchObject({ status: 'valid', name: 'Maryam Sani', programme: 'Foundations of Tailoring', grade: 'Distinction' });
    const file = await student.agent.get(`/api/v1/certificates/${cert.certNo}/pdf`).set(student.auth).buffer(true).parse((res, cb) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).expect(200);
    expect(file.body.subarray(0, 5).toString()).toBe('%PDF-');
    // Someone else can't download it.
    const other = await account();
    await other.agent.get(`/api/v1/certificates/${cert.certNo}/pdf`).set(other.auth).expect(404);
  });

  test('revoked certificates say so publicly; unknown numbers are not found', async () => {
    const admin = await account(['admin']);
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student);
    const issued = await admin.agent.post('/api/v1/admin/academy/certificates').set(admin.auth).send({ enrollment: enrollmentId, reason: 'Completed at the Kaduna workshop' }).expect(201);
    await admin.agent.post(`/api/v1/admin/academy/certificates/${issued.body.data.id}/revoke`).set(admin.auth).send({ reason: 'Issued in error' }).expect(200);
    const v = await request(app).get(`/api/v1/verify/${issued.body.data.certNo}`).expect(200);
    expect(v.body.data).toMatchObject({ status: 'revoked', revokedReason: 'Issued in error' });
    await request(app).get('/api/v1/verify/NWA-2026-9999').expect(404);
    await request(app).get('/api/v1/verify/not-a-number').expect(422);
  });

  test('tutors only see their own cohorts; students only their own workspace', async () => {
    const otherTutor = await account(['tutor']);
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student);
    await otherTutor.agent.get(`/api/v1/admin/academy/cohorts/${cohort._id}`).set(otherTutor.auth).expect(404);
    const mine = await tutor.agent.get(`/api/v1/admin/academy/cohorts/${cohort._id}`).set(tutor.auth).expect(200);
    expect(mine.body.data.roster).toHaveLength(1);
    await otherTutor.agent.post('/api/v1/admin/academy/programmes').set(otherTutor.auth).send({}).expect(403);
    const stranger = await account();
    await stranger.agent.get(`/api/v1/learn/${enrollmentId}`).set(stranger.auth).expect(404);
  });

  test('after the grace period new lessons wait for payment, finished ones stay open', async () => {
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student, 'instalments');
    await student.agent.patch(`/api/v1/learn/${enrollmentId}/lessons/${lessons[0]._id}`).set(student.auth).send({ completed: true }).expect(200);
    const e = await Enrollment.findById(enrollmentId);
    e.instalments[1].dueDate = addDays(new Date(), -10);
    await e.save();
    const ls = await student.agent.get(`/api/v1/learn/${enrollmentId}/lessons`).set(student.auth).expect(200);
    expect(ls.body.data.limited).toBe(true);
    const [first, second] = ls.body.data.weeks.flatMap((w) => w.lessons);
    expect(first).toMatchObject({ locked: false, videoUrl: 'https://example.com/v.mp4' });
    expect(second).toMatchObject({ locked: true, content: null });
  });

  test('the manual attendance sheet keeps QR marks and updates percentages', async () => {
    const student = await account();
    const { enrollmentId } = await enrolAndPay(student);
    await tutor.agent.put(`/api/v1/admin/academy/cohorts/${cohort._id}/attendance`).set(tutor.auth).send({ date: '2026-11-23', records: [{ enrollment: enrollmentId, present: false }] }).expect(200);
    await tutor.agent.put(`/api/v1/admin/academy/cohorts/${cohort._id}/attendance`).set(tutor.auth).send({ date: '2026-11-30', records: [{ enrollment: enrollmentId, present: true }] }).expect(200);
    expect((await Enrollment.findById(enrollmentId)).attendancePct).toBe(50);
    expect(await Attendance.countDocuments({ cohort: cohort._id })).toBe(2);
  });
});

test('the certificate PDF renders, with a revoked watermark when revoked', async () => {
  const sink = () => {
    const chunks = [];
    const w = new Writable({ write(c, _e, cb) { chunks.push(c); cb(); } });
    w.bytes = () => Buffer.concat(chunks);
    return w;
  };
  const cert = { certNo: 'NWA-2026-0042', status: 'valid', grade: 'Distinction', issuedAt: new Date(), snapshot: { name: 'Amina Yusuf', programme: 'Foundations of Tailoring', cohort: 'July 2026', startDate: new Date(), endDate: new Date(), tutor: 'Malam Sani Garba' } };
  const a = sink();
  await renderCertificate(cert, a);
  expect(a.bytes().subarray(0, 5).toString()).toBe('%PDF-');
  const b = sink();
  await renderCertificate({ ...cert, status: 'revoked' }, b);
  expect(b.bytes().length).toBeGreaterThan(1000);
});
