/**
 * Recruitment (admin only): jobs, the applicant pipeline, interviews and
 * practical tests (booked through the same calendar as fittings), stage
 * emails, and "Mark hired", which turns an applicant into a member of staff.
 */
import { APPLICATION_STAGES, APPLICATION_STATUS_LABELS, APPOINTMENT_TYPE_LABELS } from '@northwear/shared/constants';
import { Job, Application, Appointment, Staff, User } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { paginate, escapeRegex } from '../utils/paginate.js';
import { sendEmail } from '../services/email/mailer.js';
import { bookAppointment, computeSlots, sendAppointmentEmail, formatWhen } from '../services/appointments.js';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { jobView, boardCard, appointmentView } from '../services/careers/serialize.js';
import { getStageEmails, saveStageEmails, renderStageEmail, DEFAULT_STAGE_EMAILS } from '../services/careers/stageEmails.js';

const appUrl = () => `${env.CLIENT_URL}/account/applications`;
const day = (d) => (d ? new Date(`${d}T23:59:59+01:00`) : null);

/* ───────────────────────── Jobs ───────────────────────── */

export async function listJobs(_req, res) {
  const jobs = await Job.find({}).sort({ open: -1, createdAt: -1 }).lean();
  const counts = await Application.aggregate([{ $group: { _id: { job: '$job', status: '$status' }, n: { $sum: 1 } } }]);
  const per = new Map();
  for (const c of counts) {
    const k = String(c._id.job);
    const m = per.get(k) || { total: 0, active: 0, new: 0 };
    m.total += c.n;
    if (!['hired', 'rejected'].includes(c._id.status)) m.active += c.n;
    if (c._id.status === 'applied') m.new += c.n;
    per.set(k, m);
  }
  return ok(res, {
    jobs: jobs.map((j) => ({ ...jobView(j), published: j.open, applications: per.get(String(j._id)) || { total: 0, active: 0, new: 0 } })),
    talentPool: per.get('null') || { total: 0, active: 0, new: 0 },
  });
}

export async function getJob(req, res) {
  const j = await Job.findById(req.params.id).lean();
  if (!j) throw AppError.notFound('We couldn’t find that role.');
  return ok(res, { ...jobView(j), published: j.open });
}

const jobFields = (b) => ({ ...b, closesAt: b.closesAt ? day(b.closesAt) : null });

export async function createJob(req, res) {
  const j = await Job.create(jobFields(req.body));
  return created(res, { id: String(j._id), slug: j.slug });
}

export async function updateJob(req, res) {
  const j = await Job.findById(req.params.id);
  if (!j) throw AppError.notFound('We couldn’t find that role.');
  Object.assign(j, jobFields(req.body));
  await j.save();
  return ok(res, { id: String(j._id), slug: j.slug });
}

export async function removeJob(req, res) {
  const j = await Job.findById(req.params.id);
  if (!j) throw AppError.notFound();
  if (await Application.exists({ job: j._id })) throw AppError.conflict('People have applied for this role, so it can’t be deleted. Close it instead: it comes off the careers page and their applications stay.');
  await j.softDelete();
  return ok(res, { id: String(j._id) });
}

/* ───────────────────────── Pipeline ───────────────────────── */

const jobFilter = (job) => (job === 'talent-pool' ? { job: null } : job ? { job } : {});

/** Everything for the Kanban: active applications plus the last 60 days of hired and declined. */
export async function board(req, res) {
  const since = new Date(Date.now() - 60 * 86_400_000);
  const filter = { ...jobFilter(req.query.job), $or: [{ status: { $nin: ['hired', 'rejected'] } }, { updatedAt: { $gte: since } }] };
  if (req.query.verified) filter.verifiedGraduate = true;
  const rows = await Application.find(filter).populate('job', 'title').populate('user', 'name').sort({ rank: 1 }).limit(500).lean();
  return ok(res, rows.map(boardCard));
}

export async function listApplications(req, res) {
  const filter = { ...jobFilter(req.query.job) };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.verified) filter.verifiedGraduate = true;
  if (req.query.q) {
    const rx = { $regex: escapeRegex(req.query.q), $options: 'i' };
    filter.$or = [{ 'details.name': rx }, { 'details.email': rx }, { 'details.phone': rx }, { skills: rx }];
  }
  const { items, meta } = await paginate(Application, {
    filter,
    page: req.query.page,
    limit: req.query.limit,
    sort: req.query.sort,
    sortable: ['createdAt', 'rating', 'yearsExperience'],
    defaultSort: '-createdAt',
    populate: [{ path: 'job', select: 'title' }, { path: 'user', select: 'name' }],
  });
  return ok(res, items.map((a) => ({ ...boardCard(a), email: a.details?.email, phone: a.details?.phone, statusLabel: APPLICATION_STATUS_LABELS[a.status] })), meta);
}

async function detailFor(id) {
  const a = await Application.findById(id)
    .populate('job', 'title slug department type')
    .populate('user', 'name email phone roles avatarUrl')
    .populate('certificateId', 'certNo status grade snapshot issuedAt')
    .populate('stageHistory.by', 'name')
    .populate('notes.by', 'name')
    .lean();
  if (!a) throw AppError.notFound('We couldn’t find that application.');
  const [appointments, others] = await Promise.all([
    Appointment.find({ application: a._id }).populate({ path: 'staff', populate: { path: 'user', select: 'name' } }).sort({ start: 1 }).lean(),
    Application.find({ user: a.user?._id, _id: { $ne: a._id } }, 'job status createdAt').populate('job', 'title').lean(),
  ]);
  const c = a.certificateId;
  return {
    ...boardCard(a),
    statusLabel: APPLICATION_STATUS_LABELS[a.status],
    details: { name: a.details?.name || a.user?.name, email: a.details?.email || a.user?.email, phone: a.details?.phone || a.user?.phone },
    account: a.user ? { id: String(a.user._id), name: a.user.name, avatarUrl: a.user.avatarUrl || null, isStaff: a.user.roles?.includes('staff') } : null,
    job: a.job ? { id: String(a.job._id), title: a.job.title, slug: a.job.slug, department: a.job.department } : null,
    coverNote: a.coverNote || '',
    skills: a.skills || [],
    portfolio: (a.portfolioImages || []).map((p) => ({ url: p.url, caption: p.caption || '' })),
    cv: a.cv?.publicId ? { name: a.cv.name || 'CV.pdf', url: `/careers/applications/${a._id}/cv` } : null,
    certificate: a.certNo
      ? {
          certNo: a.certNo,
          verified: !!a.verifiedGraduate,
          note: a.certificateNote || null,
          status: c?.status || null,
          name: c?.snapshot?.name || null,
          programme: c?.snapshot?.programme || null,
          grade: c?.grade || null,
          issuedAt: c?.issuedAt || null,
        }
      : null,
    history: (a.stageHistory || []).map((h) => ({ status: h.status, label: APPLICATION_STATUS_LABELS[h.status], at: h.at, by: h.by?.name || null, emailed: !!h.emailed })),
    notes: (a.notes || []).map((n) => ({ id: String(n._id), text: n.text, at: n.at, by: n.by?.name || 'Team' })).reverse(),
    appointments: appointments.map(appointmentView),
    otherApplications: others.map((o) => ({ id: String(o._id), job: o.job?.title || 'Talent pool', status: o.status, statusLabel: APPLICATION_STATUS_LABELS[o.status] })),
    hiredStaff: a.hiredStaff ? String(a.hiredStaff) : null,
  };
}

export async function getApplication(req, res) {
  return ok(res, await detailFor(req.params.id));
}

/** Emails the applicant the (editable) message for a stage. Failures are logged, never thrown. */
async function emailStage(a, stage) {
  try {
    const job = a.job?.title || (await Job.findById(a.job, 'title').lean())?.title;
    const msg = await renderStageEmail(stage, { name: a.details?.name, job });
    if (!msg || !a.details?.email) return false;
    await sendEmail(a.details.email, 'applicationStage', { ...msg, url: appUrl(), stage });
    return true;
  } catch (err) {
    logger.error({ err, id: String(a._id) }, 'Stage email failed');
    return false;
  }
}

export async function move(req, res) {
  const a = await Application.findById(req.params.id);
  if (!a) throw AppError.notFound();
  const { status, notify } = req.body;
  if (a.status === status) return ok(res, await detailFor(a._id));
  if (a.status === 'hired') throw AppError.badRequest('They’ve already been hired. Manage them under Staff.');
  if (status === 'hired') throw AppError.badRequest('Use “Mark hired” so we can set up their staff account.', { status: 'Use Mark hired' });
  const emailed = notify ? await emailStage(a, status) : false;
  a.status = status;
  a.rank = Date.now();
  a.stageHistory.push({ status, at: new Date(), by: req.user._id, emailed });
  await a.save();
  return ok(res, await detailFor(a._id));
}

export async function update(req, res) {
  const a = await Application.findById(req.params.id);
  if (!a) throw AppError.notFound();
  if (req.body.rating !== undefined) a.rating = req.body.rating;
  if (req.body.note) a.notes.push({ by: req.user._id, text: req.body.note, at: new Date() });
  await a.save();
  return ok(res, await detailFor(a._id));
}

/** Free times for an interview or practical test (same calendar as fittings). */
export async function slots(req, res) {
  return ok(res, await computeSlots({ type: req.query.type, from: req.query.from, days: req.query.days || 14 }));
}

export async function schedule(req, res) {
  const a = await Application.findById(req.params.id).populate('job', 'title');
  if (!a) throw AppError.notFound();
  const { type, start, notes } = req.body;
  const appt = await bookAppointment({ type, start, user: a.user, notes: notes || `${APPOINTMENT_TYPE_LABELS[type]} for ${a.job?.title || 'the talent pool'}`, ignoreLead: true, notify: false });
  appt.application = a._id;
  await appt.save();
  await sendAppointmentEmail(appt, 'appointmentConfirmed', { url: appUrl() });
  // Scheduling moves them along if they're behind that stage (the booking email is enough; no stage email).
  if (APPLICATION_STAGES.indexOf(a.status) < APPLICATION_STAGES.indexOf(type) && a.status !== 'rejected') {
    a.status = type;
    a.rank = Date.now();
    a.stageHistory.push({ status: type, at: new Date(), by: req.user._id, emailed: false });
  }
  a.notes.push({ by: req.user._id, text: `${APPOINTMENT_TYPE_LABELS[type]} booked for ${formatWhen(appt.start)}.`, at: new Date() });
  await a.save();
  return created(res, await detailFor(a._id));
}

/**
 * "Mark hired": creates (or reactivates) their Staff record, gives the
 * account the staff role, records the move and sends the welcome.
 */
export async function hire(req, res) {
  const a = await Application.findById(req.params.id).populate('job', 'title');
  if (!a) throw AppError.notFound();
  if (a.status === 'hired') throw AppError.conflict('Already hired.');
  const { title, skills } = req.body;
  const staff = await Staff.findOneAndUpdate(
    { user: a.user },
    { $set: { title, active: true }, $addToSet: { skills: { $each: skills.length ? skills : a.skills || [] } } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  await User.updateOne({ _id: a.user }, { $addToSet: { roles: 'staff' } });
  const emailed = await emailStage(a, 'hired');
  a.status = 'hired';
  a.hiredStaff = staff._id;
  a.rank = Date.now();
  a.stageHistory.push({ status: 'hired', at: new Date(), by: req.user._id, emailed });
  a.notes.push({ by: req.user._id, text: `Hired as ${title}.`, at: new Date() });
  await a.save();
  logger.info({ application: String(a._id), staff: String(staff._id) }, 'Applicant hired');
  return ok(res, { ...(await detailFor(a._id)), staffId: String(staff._id) });
}

/* ───────────────────────── Stage emails ───────────────────────── */

export async function stageEmails(_req, res) {
  return ok(res, { templates: await getStageEmails(), defaults: DEFAULT_STAGE_EMAILS });
}
export async function saveEmails(req, res) {
  await saveStageEmails(req.body);
  return ok(res, { templates: await getStageEmails() });
}

/* ───────────────────────── Staff ───────────────────────── */

export async function listStaff(_req, res) {
  const staff = await Staff.find({}).populate('user', 'name email phone avatarUrl roles').sort({ active: -1, createdAt: 1 }).lean();
  const upcoming = await Appointment.aggregate([
    { $match: { staff: { $in: staff.map((s) => s._id) }, start: { $gte: new Date() }, status: { $in: ['pending', 'confirmed'] } } },
    { $group: { _id: '$staff', n: { $sum: 1 } } },
  ]);
  const count = new Map(upcoming.map((u) => [String(u._id), u.n]));
  return ok(
    res,
    staff.map((s) => ({
      id: String(s._id),
      name: s.user?.name,
      email: s.user?.email,
      phone: s.user?.phone || null,
      avatarUrl: s.user?.avatarUrl || null,
      title: s.title,
      skills: s.skills || [],
      bio: s.bio || '',
      active: s.active,
      availability: (s.availability || []).map(({ day: d, start, end }) => ({ day: d, start, end })),
      upcoming: count.get(String(s._id)) || 0,
      since: s.createdAt,
    }))
  );
}

export async function updateStaff(req, res) {
  const s = await Staff.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!s) throw AppError.notFound();
  return ok(res, { id: String(s._id), active: s.active });
}
