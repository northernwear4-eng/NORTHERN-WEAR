/** Public academy pages, enrolment, waitlist and certificate verification. */
import { Programme, Cohort, Lesson, Assignment, Staff, Testimonial, Certificate, Enrollment } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { escapeRegex } from '../utils/paginate.js';
import { programmeCard, cohortView, certificateView } from '../services/academy/serialize.js';
import { startEnrolment, planFor, enrollableCohort } from '../services/academy/enrolment.js';

const UPCOMING = { status: { $in: ['open', 'full'] } };

/** Soonest cohort per programme that people can still join (or queue for). */
async function nextCohorts(programmeIds) {
  const cohorts = await Cohort.find({ programme: { $in: programmeIds }, ...UPCOMING }).sort({ startDate: 1 }).lean();
  const map = new Map();
  for (const c of cohorts) {
    const key = String(c.programme);
    const current = map.get(key);
    // Prefer the first cohort with seats; fall back to the first full one.
    if (!current || (current.status === 'full' && c.status === 'open')) map.set(key, c);
  }
  return map;
}

export async function listProgrammes(_req, res) {
  const programmes = await Programme.find({ published: true }).sort({ fee: 1 }).lean();
  const next = await nextCohorts(programmes.map((p) => p._id));
  return ok(res, programmes.map((p) => programmeCard(p, next.get(String(p._id)))));
}

async function tutorCards(userIds) {
  const staff = await Staff.find({ user: { $in: userIds }, active: true }).populate('user', 'name avatarUrl').lean();
  return staff.map((s) => ({ id: String(s.user?._id), name: s.user?.name, title: s.title, bio: s.bio || null, skills: s.skills || [], photoUrl: s.photoUrl || s.user?.avatarUrl || null }));
}

export async function getProgramme(req, res) {
  const p = await Programme.findOne({ slug: req.params.slug, published: true }).lean();
  if (!p) throw AppError.notFound('We couldn’t find that programme.');
  const [cohorts, lessonCount, assignments, graduates, stories, mine] = await Promise.all([
    Cohort.find({ programme: p._id, ...UPCOMING }).sort({ startDate: 1 }).lean(),
    Lesson.countDocuments({ programme: p._id }),
    Assignment.find({ programme: p._id }, 'isPractical isFinalProject').lean(),
    Certificate.countDocuments({ programme: p._id, status: 'valid' }),
    Testimonial.find({ published: true, context: { $regex: escapeRegex('Graduate'), $options: 'i' } }).sort({ order: 1 }).limit(6).lean(),
    req.user ? Enrollment.find({ user: req.user._id, programme: p._id, status: { $in: ['active', 'completed'] } }, 'cohort status').lean() : [],
  ]);
  const tutorIds = [...new Set(cohorts.flatMap((c) => c.tutors.map(String)))];
  // Stories about this programme first, then other graduates.
  const ranked = stories.sort((a, b) => Number(b.context?.includes(p.title)) - Number(a.context?.includes(p.title))).slice(0, 3);
  return ok(res, {
    ...programmeCard(p, cohorts.find((c) => c.status === 'open') || cohorts[0]),
    description: p.description || null,
    outcomes: p.outcomes || [],
    curriculum: p.curriculum || [],
    kitIncluded: p.kitIncluded || [],
    faqs: p.faqs || [],
    certificateRules: p.certificateRules,
    cohorts: cohorts.map((c) => cohortView(c, { me: req.user?._id })),
    tutors: await tutorCards(tutorIds),
    stats: { lessons: lessonCount, practicals: assignments.filter((a) => a.isPractical && !a.isFinalProject).length, finalProject: assignments.some((a) => a.isFinalProject), graduates },
    stories: ranked.map((t) => ({ id: String(t._id), name: t.name, context: t.context, quote: t.quote, photoUrl: t.photoUrl || null })),
    mine: mine.map((e) => ({ enrollment: String(e._id), cohort: String(e.cohort), status: e.status })),
  });
}

/** Everything the enrol page needs: the cohort, its siblings and both fee plans. */
export async function getCohort(req, res) {
  const cohort = await enrollableCohort(req.params.id);
  const p = cohort.programme;
  const [siblings, mine] = await Promise.all([
    Cohort.find({ programme: p._id, ...UPCOMING }).sort({ startDate: 1 }).lean(),
    req.user ? Enrollment.findOne({ user: req.user._id, cohort: cohort._id }, 'status').lean() : null,
  ]);
  const plans = { full: planFor(p, cohort, 'full') };
  if (p.instalmentPlan?.allowed && p.instalmentPlan.parts > 1) plans.instalments = planFor(p, cohort, 'instalments');
  return ok(res, {
    cohort: cohortView(cohort.toObject(), { me: req.user?._id }),
    programme: programmeCard(p.toObject()),
    cohorts: siblings.map((c) => cohortView(c, { me: req.user?._id })),
    plans: Object.fromEntries(Object.entries(plans).map(([k, parts]) => [k, parts.map(({ n, amount, dueDate }) => ({ n, amount, dueDate }))])),
    mine: mine && ['active', 'completed'].includes(mine.status) ? { enrollment: String(mine._id), status: mine.status } : null,
    prefill: req.user ? { name: req.user.name, email: req.user.email, phone: req.user.phone || '' } : null,
  });
}

export async function enrol(req, res) {
  return created(res, await startEnrolment(req.user, req.params.id, req.body));
}

export async function joinWaitlist(req, res) {
  const cohort = await enrollableCohort(req.params.id);
  if (cohort.status === 'open' && cohort.capacity > cohort.enrolledCount)
    throw AppError.conflict('Good news: there are seats left. You can enrol straight away.');
  if (!['open', 'full'].includes(cohort.status)) throw AppError.badRequest('This cohort has already started.');
  await Cohort.updateOne({ _id: cohort._id }, { $addToSet: { waitlist: req.user._id } });
  const fresh = await Cohort.findById(cohort._id).lean();
  return ok(res, { ...cohortView(fresh, { me: req.user._id }), position: fresh.waitlist.findIndex((u) => String(u) === String(req.user._id)) + 1 });
}

export async function leaveWaitlist(req, res) {
  await Cohort.updateOne({ _id: req.params.id }, { $pull: { waitlist: req.user._id } });
  const fresh = await Cohort.findById(req.params.id).lean();
  if (!fresh) throw AppError.notFound();
  return ok(res, cohortView(fresh, { me: req.user._id }));
}

/** Public certificate check. Shows only what's printed on the certificate. */
export async function verify(req, res) {
  const cert = await Certificate.findOne({ certNo: req.params.certNo }).lean();
  if (!cert) throw AppError.notFound('No certificate has that number.');
  const v = certificateView(cert);
  return ok(res, { certNo: v.certNo, status: v.status, name: v.name, programme: v.programme, cohort: v.cohort, startDate: v.startDate, endDate: v.endDate, grade: v.grade, issuedAt: v.issuedAt, revokedReason: v.revokedReason, revokedAt: v.revokedAt });
}
