/**
 * Demo academy activity, relative to today so it always looks current:
 *  - a Masterclass cohort in its fifth week, with seven students at different
 *    stages (one owes an overdue instalment, one is behind on attendance),
 *    attendance sheets, lesson progress and work waiting to be graded;
 *  - a Foundations cohort that finished three months ago, with certificates
 *    (one revoked) so the verification page has something to show.
 * Amina (amina@northwear.test) is in both.
 */
import { instalmentSchedule, sessionsBetween, addDays } from '../../services/academy/schedule.js';
import { gradeFor } from '../../services/academy/rules.js';
import { img } from './media.js';

const PHOTOS = [
  'photo-1746395592054-dc3aed101f72',
  'photo-1788033955883-e7e938162658',
  'photo-1771587756631-6cffb69fc434',
  'photo-1620511450270-47162b983078',
  'photo-1617244147299-5ef406921c35',
  'photo-1620932934121-64b011924f08',
];
const photos = (k, n) => Array.from({ length: n }, (_, i) => ({ url: img(PHOTOS[(k + i) % PHOTOS.length]).url, publicId: `seed/${k}-${i}` }));

const CLASSMATES = [
  { key: 'fatima', name: 'Fatima Sani', email: 'fatima.sani@example.com', phone: '+2348021112233' },
  { key: 'usman', name: 'Usman Garba', email: 'usman.garba@example.com', phone: '+2348032223344' },
  { key: 'halima', name: 'Halima Bello', email: 'halima.bello@example.com', phone: '+2348053334455' },
  { key: 'aisha', name: 'Aisha Danjuma', email: 'aisha.danjuma@example.com', phone: '+2348064445566' },
  { key: 'musa', name: 'Musa Abdullahi', email: 'musa.abdullahi@example.com', phone: '+2348075556677' },
  { key: 'rakiya', name: 'Rakiya Ibrahim', email: 'rakiya.ibrahim@example.com', phone: '+2348086667788' },
  { key: 'ibrahimk', name: 'Ibrahim Kabiru', email: 'ibrahim.kabiru@example.com', phone: '+2348097778899' },
  { key: 'yakubu', name: 'Yakubu Tanko', email: 'yakubu.tanko@example.com', phone: '+2348108889900' },
  { key: 'sadiq', name: 'Sadiq Aliyu', email: 'sadiq.aliyu@example.com', phone: '+2348119990011' },
];

/** Deterministic "random" so every seed gives the same demo. */
const chance = (seed) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};

export async function seedAcademyProgress({ M, users, password, cohorts, programmes, tutor }) {
  const now = new Date();
  const people = { amina: users.amina };
  for (const c of CLASSMATES) {
    const u = new M.User({ name: c.name, email: c.email, phone: c.phone, roles: ['customer', 'student'], emailVerified: true });
    await u.setPassword(password);
    people[c.key] = await u.save();
  }
  await M.User.updateOne({ _id: users.amina._id }, { $addToSet: { roles: 'student' } });

  /* ── The Masterclass, in its fifth week ── */
  const live = cohorts.masterclassNow;
  const mc = programmes.masterclass;
  const mcLessons = await M.Lesson.find({ programme: mc._id }).sort({ week: 1, order: 1 }).lean();
  const mcAssignments = await M.Assignment.find({ programme: mc._id }).sort({ week: 1 }).lean();
  const sessions = sessionsBetween(live, live.startDate, now).filter((s) => s.end < now);

  // attendance: share of sessions attended; plan: payment situation; work: per assignment [scores] | 'submitted' | 'resubmit'
  const roster = [
    { who: 'amina', attendance: 0.9, plan: 'full', lessonsDone: 0.8, work: [[9, 8, 9], 'submitted'] },
    { who: 'fatima', attendance: 1, plan: 'full', lessonsDone: 0.9, work: [[8, 8, 8], [9, 9, 9], 'submitted'] },
    { who: 'usman', attendance: 0.8, plan: 'overdue', lessonsDone: 0.55, work: ['resubmit'] },
    { who: 'halima', attendance: 0.85, plan: 'instalments', lessonsDone: 0.7, work: [[7, 7, 7], 'submitted'] },
    { who: 'aisha', attendance: 0.95, plan: 'full', lessonsDone: 0.85, work: [[10, 9, 9], [8, 9, 8]] },
    { who: 'musa', attendance: 0.6, plan: 'full', lessonsDone: 0.4, work: ['submitted'] },
    { who: 'rakiya', attendance: 0.9, plan: 'instalments', lessonsDone: 0.75, work: [[8, 7, 8], 'submitted'] },
  ];
  const FEEDBACK = [
    'Clean, even seams and the yoke sits flat. Watch your pressing on the curved edges: press from the inside out.',
    'Good drafting. The sleeve gusset is a touch tight; add 1 cm next time and it will move better.',
    'Lovely finishing inside. Check your chest measurement against the block before cutting.',
  ];

  const enrolments = [];
  for (const [i, r] of roster.entries()) {
    const u = people[r.who];
    const activatedAt = addDays(live.startDate, -12 + i);
    const parts = r.plan === 'full' ? 1 : mc.instalmentPlan.parts;
    const instalments = instalmentSchedule({ fee: mc.fee, parts, startDate: live.startDate, durationWeeks: mc.durationWeeks, now: activatedAt });
    instalments[0].paidAt = activatedAt;
    if (r.plan === 'instalments') instalments.forEach((p) => (p.paidAt = p.paidAt || addDays(p.dueDate, -2)));
    const amountPaid = instalments.filter((p) => p.paidAt).reduce((s, p) => s + p.amount, 0);
    const unpaid = instalments.find((p) => !p.paidAt);

    const doneCount = Math.round(mcLessons.length * r.lessonsDone);
    const e = await M.Enrollment.create({
      user: u._id,
      cohort: live._id,
      programme: mc._id,
      status: 'active',
      details: { name: u.name, email: u.email, phone: u.phone, experience: i % 3 === 0 ? 'professional' : 'some', goal: i === 0 ? 'Add babban riga to the orders I take at home.' : undefined },
      paymentPlan: parts > 1 ? 'instalments' : 'full',
      fee: mc.fee,
      instalments,
      paymentRefs: instalments.filter((p) => p.paidAt).map((p, n) => `SEED_${r.who.toUpperCase()}_${n + 1}`),
      amountPaid,
      balanceDue: mc.fee - amountPaid,
      nextInstalmentDue: unpaid?.dueDate,
      remindersSent: unpaid ? [`${unpaid.n}:pre`, `${unpaid.n}:due`, `${unpaid.n}:late`] : [],
      progress: {
        completedLessons: mcLessons.slice(0, doneCount).map((l) => l._id),
        videoPositions: Object.fromEntries(mcLessons.filter((l) => l.type === 'video').slice(0, 2).map((l, k) => [String(l._id), k ? 214 : 0])),
        lastLesson: mcLessons[Math.min(doneCount, mcLessons.length - 1)]._id,
      },
      activatedAt,
      createdAt: activatedAt,
    });
    enrolments.push({ e, r });

    // Work
    for (const [k, w] of r.work.entries()) {
      const a = mcAssignments[k];
      if (!a || !w) continue;
      const submittedAt = addDays(live.startDate, (a.week - 1) * 7 + a.dueOffsetDays - 1);
      const base = { assignment: a._id, enrollment: e._id, images: photos(i + k, 3), note: k === 0 ? 'Front, back and the inside of the yoke. The lining was hard!' : undefined, submittedAt };
      if (Array.isArray(w)) {
        const scores = a.rubric.map((c, n) => ({ criterion: c.criterion, score: w[n] ?? 0, maxScore: c.maxScore }));
        await M.Submission.create({ ...base, status: 'graded', scores, score: scores.reduce((s, x) => s + x.score, 0), maxScore: scores.reduce((s, x) => s + x.maxScore, 0), feedback: FEEDBACK[(i + k) % FEEDBACK.length], gradedBy: tutor._id, gradedAt: addDays(submittedAt, 2) });
      } else if (w === 'resubmit') {
        const scores = a.rubric.map((c) => ({ criterion: c.criterion, score: 4, maxScore: c.maxScore }));
        await M.Submission.create({ ...base, status: 'resubmit', scores, score: 12, maxScore: 30, feedback: 'The seams have puckered along the yoke. Unpick the lining, press the seam allowances open and sew it again at a slower speed. You can do this.', gradedBy: tutor._id, gradedAt: addDays(submittedAt, 2) });
      } else {
        await M.Submission.create({ ...base, status: 'submitted', submittedAt: addDays(now, -1 - (i % 3)) });
      }
    }
  }

  // Attendance sheets for every session so far
  for (const [n, s] of sessions.entries()) {
    await M.Attendance.create({
      cohort: live._id,
      sessionDate: new Date(`${s.day}T00:00:00Z`),
      records: enrolments.map(({ e, r }, i) => ({ enrollment: e._id, present: chance(n * 7 + i) < r.attendance, method: (n + i) % 4 ? 'qr' : 'manual', at: s.start })),
    });
  }
  for (const { e } of enrolments) {
    const attended = await M.Attendance.countDocuments({ cohort: live._id, records: { $elemMatch: { enrollment: e._id, present: true } } });
    e.attendancePct = sessions.length ? Math.round((attended / sessions.length) * 100) : 0;
    await e.save();
  }
  await M.Cohort.updateOne({ _id: live._id }, { enrolledCount: enrolments.length });

  /* ── Foundations, finished three months ago ── */
  const past = cohorts.foundationsPast;
  const fd = programmes.foundations;
  const fdLessons = await M.Lesson.find({ programme: fd._id }, '_id').lean();
  const graduates = [
    { who: 'amina', pct: 76, attendance: 92 },
    { who: 'ibrahimk', pct: 88, attendance: 96 },
    { who: 'yakubu', pct: 61, attendance: 84 },
    { who: 'sadiq', pct: 55, attendance: 81, revoked: 'Issued before the final project was graded. A corrected certificate will follow once it is.' },
  ];
  const certificates = [];
  for (const [i, g] of graduates.entries()) {
    const u = people[g.who];
    const issuedAt = addDays(past.endDate, 3 + i);
    const grade = gradeFor(g.pct);
    const e = await M.Enrollment.create({
      user: u._id,
      cohort: past._id,
      programme: fd._id,
      status: 'completed',
      details: { name: u.name, email: u.email, phone: u.phone, experience: 'none' },
      paymentPlan: 'full',
      fee: fd.fee,
      instalments: [{ n: 1, amount: fd.fee, dueDate: addDays(past.startDate, -14), paidAt: addDays(past.startDate, -14 + i), ref: `SEED_FD_${i}` }],
      paymentRefs: [`SEED_FD_${i}`],
      amountPaid: fd.fee,
      balanceDue: 0,
      progress: { completedLessons: fdLessons.map((l) => l._id) },
      attendancePct: g.attendance,
      finalGrade: grade,
      activatedAt: addDays(past.startDate, -14 + i),
      completedAt: issuedAt,
    });
    const year = String(issuedAt.getUTCFullYear());
    const seq = await M.nextSeq(`certificate-${year}`, 0);
    certificates.push(
      await M.Certificate.create({
        certNo: `NWA-${year}-${String(seq).padStart(4, '0')}`,
        enrollment: e._id,
        user: u._id,
        programme: fd._id,
        cohort: past._id,
        issuedAt,
        grade,
        pdfUrl: `/api/v1/certificates/NWA-${year}-${String(seq).padStart(4, '0')}/pdf`,
        status: g.revoked ? 'revoked' : 'valid',
        revokedReason: g.revoked,
        revokedAt: g.revoked ? addDays(issuedAt, 4) : undefined,
        snapshot: { name: u.name, programme: fd.title, cohort: past.name, startDate: past.startDate, endDate: past.endDate, tutor: tutor.name },
      })
    );
  }
  await M.Cohort.updateOne({ _id: past._id }, { enrolledCount: graduates.length });

  // Someone on the waitlist for the full February Masterclass
  await M.Cohort.updateOne({ programme: mc._id, status: 'full' }, { $addToSet: { waitlist: { $each: [people.yakubu._id, users.zainab._id] } } });

  return { students: enrolments.length, sessions: sessions.length, certificates: certificates.map((c) => c.certNo) };
}
