/**
 * Careers, public side: job listings, the application (portfolio uploads work
 * before sign-in, so nobody is blocked), the certificate check, and the
 * applicant's own tracker.
 */
import crypto from 'node:crypto';
import multer from 'multer';
import { CAREERS, ERROR_CODES } from '@northwear/shared/constants';
import { Job, Application, Appointment, User } from '../models/index.js';
import { ok, created } from '../utils/respond.js';
import { AppError } from '../utils/AppError.js';
import { escapeRegex } from '../utils/paginate.js';
import { storage } from '../services/storage/index.js';
import { sendEmail } from '../services/email/mailer.js';
import env from '../config/env.js';
import logger from '../config/logger.js';
import { jobCard, jobView, myApplicationView } from '../services/careers/serialize.js';
import { checkGraduate } from '../services/careers/graduate.js';

const TALENT_POOL = 'talent-pool';
const isOpen = (j) => j.open && (!j.closesAt || j.closesAt > new Date());

/* ───────────────────────── Jobs ───────────────────────── */

export async function listJobs(req, res) {
  const { q, department, type, location } = req.query;
  const base = { open: true, $or: [{ closesAt: null }, { closesAt: { $exists: false } }, { closesAt: { $gt: new Date() } }] };
  const filter = { ...base };
  if (department) filter.department = department;
  if (type) filter.type = type;
  if (location) filter.location = location;
  if (q) {
    const rx = { $regex: escapeRegex(q), $options: 'i' };
    filter.$and = [{ $or: [{ title: rx }, { summary: rx }, { skills: rx }, { department: rx }] }];
  }
  const [jobs, all] = await Promise.all([Job.find(filter).sort({ type: 1, createdAt: -1 }).lean(), Job.find(base, 'department type location').lean()]);
  // Facet counts from every open role, so a filter never shows "0" for itself.
  const facet = (key) =>
    Object.entries(all.reduce((m, j) => ({ ...m, [j[key]]: (m[j[key]] || 0) + 1 }), {}))
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);
  return ok(res, { jobs: jobs.map((j) => jobCard(j)), facets: { department: facet('department'), type: facet('type'), location: facet('location') }, total: all.length });
}

export async function getJob(req, res) {
  const job = await Job.findOne({ slug: req.params.slug }).lean();
  if (!job) throw AppError.notFound('We couldn’t find that role. It may have been filled.');
  const [similar, mine] = await Promise.all([
    Job.find({ _id: { $ne: job._id }, open: true, $or: [{ department: job.department }, { type: job.type }] }).limit(3).lean(),
    req.user ? Application.findOne({ job: job._id, user: req.user._id }, 'status').lean() : null,
  ]);
  return ok(res, { ...jobView(job), similar: similar.map((j) => jobCard(j)), mine: mine ? { id: String(mine._id), status: mine.status } : null });
}

/* ───────────────────────── Uploads ───────────────────────── */

/** Photos and CVs go into a folder that belongs to the account, or to this browser before sign-in. */
const ownerFolder = (req) => (req.user ? `u_${req.user._id}` : `g_${req.guestId}`);
const ownedPrefixes = (req, root) => [`${root}/u_${req.user._id}/`, ...(req.guestId ? [`${root}/g_${req.guestId}/`] : [])];

export async function uploadSignature(req, res) {
  return ok(res, storage.uploadParams({ folder: `careers/${ownerFolder(req)}`, maxBytes: 10 * 1024 * 1024 }));
}

const cvUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: CAREERS.MAX_CV_MB * 1024 * 1024, files: 1 } }).single('file');
export const receiveCv = (req, res, next) =>
  cvUpload(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(AppError.badRequest(`Your CV is over ${CAREERS.MAX_CV_MB} MB. Try saving it as a smaller PDF.`));
    next(AppError.badRequest('We couldn’t read that file.'));
  });

/** CVs are PDFs only, checked by their first bytes (not the file name), and stored privately. */
export async function uploadCv(req, res) {
  if (!req.file) throw AppError.badRequest('Choose a PDF to upload.');
  if (req.file.buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw AppError.badRequest('Please upload your CV as a PDF.');
  const key = `careers-cv/${ownerFolder(req)}/${crypto.randomUUID()}`;
  await storage.saveDocument(req.file.buffer, { key });
  const name = String(req.file.originalname || 'CV.pdf').replace(/[^\w .()-]/g, '').slice(0, 120) || 'CV.pdf';
  return created(res, { publicId: key, name, size: req.file.size });
}

/* ───────────────────────── Certificate check ───────────────────────── */

const MESSAGES = {
  verified: 'Certificate found. Your application will carry the Verified Graduate mark.',
  revoked: 'This certificate is no longer valid, so we can’t add the Verified Graduate mark.',
  other_person: 'This certificate is valid but in a different name. Use the name on your certificate, or the account you studied with. You can still apply; we’ll check it by hand.',
  not_found: 'We couldn’t find a certificate with that number. Check it against your PDF.',
};

export async function checkCertificate(req, res) {
  const r = await checkGraduate({ certNo: req.body.certNo, userId: req.user?._id, name: req.body.name || req.user?.name });
  return ok(res, { state: r.state, message: MESSAGES[r.state], summary: r.state === 'not_found' ? null : r.summary });
}

/* ───────────────────────── Apply ───────────────────────── */

export async function apply(req, res) {
  const b = req.body;
  const talentPool = b.job === TALENT_POOL;
  const job = talentPool ? null : await Job.findOne({ slug: b.job }).lean();
  if (!talentPool && !job) throw AppError.notFound('We couldn’t find that role. It may have been filled.');
  if (job && !isOpen(job)) throw new AppError(409, ERROR_CODES.JOB_CLOSED, 'This role has just closed. You can still join the talent pool.');

  // One application per role (the portfolio stays on file); the talent pool can be rejoined later.
  const existing = await Application.findOne({ user: req.user._id, job: job?._id ?? null, ...(talentPool ? { status: { $nin: ['rejected', 'hired'] } } : {}) }, '_id status').lean();
  if (existing)
    throw new AppError(
      409,
      ERROR_CODES.ALREADY_APPLIED,
      talentPool ? 'You’re already in the talent pool.' : existing.status === 'rejected' ? 'You applied for this role before. Your portfolio is on file, so do look at our other roles.' : 'You’ve already applied for this role.',
      { application: String(existing._id) }
    );

  // Every upload must be one this person made (before or after signing in), and must exist.
  const photoRoots = ownedPrefixes(req, 'careers');
  if (b.portfolio.some((p) => !photoRoots.some((r) => p.publicId.startsWith(r)))) throw AppError.badRequest('Please add your photos again.', { portfolio: 'Upload your photos again' });
  const present = await Promise.all(b.portfolio.map((p) => storage.exists(p.publicId)));
  if (present.includes(false)) throw AppError.badRequest('Some photos didn’t finish uploading. Please add them again.', { portfolio: 'Upload your photos again' });
  if (b.cv && !ownedPrefixes(req, 'careers-cv').some((r) => b.cv.startsWith(r))) throw AppError.badRequest('Please upload your CV again.', { cv: 'Upload again' });

  let grad = null;
  if (b.certNo) grad = await checkGraduate({ certNo: b.certNo, userId: req.user._id, name: b.details.name });

  const d = b.details;
  const doc = {
    job: job?._id ?? null,
    user: req.user._id,
    details: { name: d.name, email: d.email, phone: d.phone },
    phone: d.phone,
    location: d.location,
    yearsExperience: d.yearsExperience,
    coverNote: d.coverNote,
    portfolioImages: b.portfolio.map((p) => ({ publicId: p.publicId, url: storage.publicUrl(p.publicId), caption: p.caption })),
    cv: b.cv ? { publicId: b.cv, name: b.cvName || 'CV.pdf' } : undefined,
    skills: [...new Set(b.skills)],
    certNo: b.certNo,
    certificateId: grad?.certificate?._id,
    verifiedGraduate: grad?.state === 'verified',
    certificateNote: grad && grad.state !== 'verified' ? grad.note : undefined,
    status: 'applied',
    stageHistory: [{ status: 'applied', at: new Date(), by: req.user._id }],
  };
  let application;
  try {
    application = await Application.create(doc);
  } catch (err) {
    if (err.code === 11000) throw new AppError(409, ERROR_CODES.ALREADY_APPLIED, 'You’ve already applied for this role.');
    throw err;
  }
  await User.updateOne({ _id: req.user._id }, { $addToSet: { roles: 'applicant' } });
  // The phone they gave us becomes the account's too, if it has none: it's how we'll call about interviews.
  if (d.phone) await User.updateOne({ _id: req.user._id, $or: [{ phone: null }, { phone: '' }] }, { $set: { phone: d.phone } });

  await sendEmail(d.email, 'applicationReceived', {
    name: d.name,
    job: job?.title,
    talentPool,
    verifiedGraduate: doc.verifiedGraduate,
    url: `${env.CLIENT_URL}/account/applications`,
  }).catch((err) => logger.error({ err }, 'Application email failed'));

  return created(res, { id: String(application._id), verifiedGraduate: doc.verifiedGraduate, certificate: grad ? { state: grad.state, message: MESSAGES[grad.state] } : null });
}

/* ───────────────────────── Applicant ───────────────────────── */

export async function myApplications(req, res) {
  const apps = await Application.find({ user: req.user._id }).populate('job', 'title slug department type').sort({ createdAt: -1 }).lean();
  const appts = await Appointment.find({ application: { $in: apps.map((a) => a._id) } })
    .populate({ path: 'staff', populate: { path: 'user', select: 'name' } })
    .sort({ start: 1 })
    .lean();
  return ok(res, apps.map((a) => myApplicationView(a, appts.filter((x) => String(x.application) === String(a._id)))));
}

/** The applicant's CV, or the team's copy of it (admins pass the role check). */
export async function cvFile(req, res) {
  const a = await Application.findById(req.params.id, 'user cv').lean();
  const allowed = a && (String(a.user) === String(req.user._id) || req.user.roles.includes('admin'));
  if (!allowed || !a.cv?.publicId) throw AppError.notFound('No CV on this application.');
  const buf = await storage.readDocument(a.cv.publicId);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${(a.cv.name || 'CV.pdf').replace(/"/g, '')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(buf);
}

