/**
 * Enrolment and fees. A seat is only taken when the provider's signed webhook
 * confirms the first payment, exactly like orders: until then the enrolment
 * waits in `pending_payment` and the cohort's seat count is untouched.
 */
import { ERROR_CODES } from '@northwear/shared/constants';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Cohort, Enrollment, User } from '../../models/index.js';
import { AppError } from '../../utils/AppError.js';
import { createPayment } from '../orders/checkout.js';
import { sendEmail } from '../email/mailer.js';
import { instalmentSchedule, nextSession } from './schedule.js';
import { checkCertificate } from './progress.js';
import { formatWhen } from '../appointments.js';

const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const fmtDate = (d) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(d));

/** Loads a cohort with its programme and checks it can take a new student. */
export async function enrollableCohort(cohortId) {
  const cohort = await Cohort.findById(cohortId).populate('programme');
  if (!cohort || !cohort.programme || cohort.programme.deletedAt || !cohort.programme.published) throw AppError.notFound('We couldn’t find that cohort.');
  return cohort;
}

const seatsLeft = (c) => Math.max(0, c.capacity - c.enrolledCount);

/** The fee schedule a student would get if they enrolled now. */
export function planFor(programme, cohort, paymentPlan, now = new Date()) {
  const parts = paymentPlan === 'instalments' && programme.instalmentPlan?.allowed ? programme.instalmentPlan.parts : 1;
  return instalmentSchedule({ fee: programme.fee, parts, startDate: cohort.startDate, durationWeeks: programme.durationWeeks, now });
}

export async function startEnrolment(user, cohortId, input) {
  const cohort = await enrollableCohort(cohortId);
  const programme = cohort.programme;

  const existing = await Enrollment.findOne({ user: user._id, cohort: cohort._id });
  if (existing && ['active', 'completed'].includes(existing.status))
    throw new AppError(409, ERROR_CODES.ALREADY_ENROLLED, 'You’re already enrolled in this cohort.', { enrollment: String(existing._id) });
  if (cohort.status !== 'open' || seatsLeft(cohort) <= 0)
    throw new AppError(409, ERROR_CODES.COHORT_FULL, 'This cohort has just filled up. Join the waitlist and we’ll message you the moment a seat opens.');
  if (input.paymentPlan === 'instalments' && !programme.instalmentPlan?.allowed)
    throw AppError.badRequest('This programme is paid in full.', { paymentPlan: 'Choose “Pay in full”' });

  const schedule = planFor(programme, cohort, input.paymentPlan);
  if (input.expectedAmount !== undefined && input.expectedAmount !== schedule[0].amount)
    throw new AppError(409, ERROR_CODES.PRICE_CHANGED, 'The fee changed while you were enrolling. Please check the new amount before paying.');

  const fields = {
    programme: programme._id,
    status: 'pending_payment',
    details: input.details,
    paymentPlan: schedule.length > 1 ? 'instalments' : 'full',
    fee: programme.fee,
    instalments: schedule,
    amountPaid: 0,
    balanceDue: programme.fee,
    nextInstalmentDue: schedule[0].dueDate,
  };
  const enrollment = existing
    ? await Enrollment.findByIdAndUpdate(existing._id, { $set: { ...fields, remindersSent: [] } }, { new: true })
    : await Enrollment.create({ user: user._id, cohort: cohort._id, ...fields });

  // A free programme needs no payment: the seat is taken straight away.
  if (programme.fee <= 0) {
    await activate(enrollment, cohort);
    return { free: true, enrollment: String(enrollment._id) };
  }

  return createPayment({
    user,
    amount: schedule[0].amount,
    email: input.details.email,
    purpose: 'enrolment',
    targetId: enrollment._id,
    returnPath: '/academy/enrolled',
    metadata: {
      kind: 'enrolment',
      email: input.details.email,
      enrollmentId: String(enrollment._id),
      parts: [1],
      programme: programme.title,
      cohort: cohort.name,
    },
  });
}

/** Pays the next instalment (or everything left with scope 'all'). */
export async function startFeePayment(user, enrollmentId, scope = 'next') {
  const enrollment = await Enrollment.findOne({ _id: enrollmentId, user: user._id }).populate('programme', 'title').populate('cohort', 'name');
  if (!enrollment) throw AppError.notFound('We couldn’t find that enrolment.');
  if (!['active', 'completed'].includes(enrollment.status)) throw AppError.badRequest('This enrolment isn’t active.');
  const unpaid = enrollment.instalments.filter((i) => !i.paidAt).sort((a, b) => a.n - b.n);
  if (!(enrollment.balanceDue > 0) || !unpaid.length) throw AppError.badRequest('You’re all paid up. Thank you!');

  const parts = scope === 'all' ? unpaid : [unpaid[0]];
  const amount = Math.min(enrollment.balanceDue, parts.reduce((s, p) => s + p.amount, 0));
  return createPayment({
    user,
    amount,
    email: enrollment.details?.email || user.email,
    purpose: 'enrolment',
    targetId: enrollment._id,
    returnPath: '/academy/enrolled',
    metadata: {
      kind: 'instalment',
      email: enrollment.details?.email || user.email,
      enrollmentId: String(enrollment._id),
      parts: parts.map((p) => p.n),
      programme: enrollment.programme?.title,
      cohort: enrollment.cohort?.name,
    },
  });
}

/**
 * Webhook side: applies a verified payment to an enrolment. Idempotent
 * through Enrollment.paymentRefs; the first payment also takes the seat.
 */
export async function fulfilAcademyPayment(payment) {
  const { enrollmentId } = payment.metadata || {};
  const applied = await Enrollment.findOneAndUpdate(
    { _id: enrollmentId, paymentRefs: { $ne: payment.ref } },
    { $push: { paymentRefs: payment.ref, ...(payment._id ? { payments: payment._id } : {}) }, $inc: { amountPaid: payment.amount } },
    { new: true }
  );
  const enrollment = applied || (await Enrollment.findById(enrollmentId));
  if (!enrollment) throw new Error(`Academy payment ${payment.ref} for a missing enrolment ${enrollmentId}`);
  if (!applied) return enrollment; // already applied by an earlier delivery

  settleInstalments(enrollment, payment);
  await enrollment.save();
  const next = enrollment.instalments.find((i) => !i.paidAt);

  const user = await User.findById(enrollment.user, 'name email').lean();
  const email = enrollment.details?.email || user?.email;
  if (enrollment.status === 'pending_payment') {
    const cohort = await Cohort.findById(enrollment.cohort).populate('programme', 'title');
    await activate(enrollment, cohort);
    const first = nextSession(cohort);
    await sendEmail(email, 'enrolmentWelcome', {
      name: enrollment.details?.name || user?.name,
      programme: cohort.programme?.title,
      cohort: cohort.name,
      startDate: fmtDate(cohort.startDate),
      firstSession: first ? formatWhen(first.start) : null,
      location: cohort.location,
      paid: naira(payment.amount),
      balance: enrollment.balanceDue > 0 ? naira(enrollment.balanceDue) : null,
      nextDue: next ? `${naira(next.amount)} by ${fmtDate(next.dueDate)}` : null,
      url: `${env.CLIENT_URL}/learn/${enrollment._id}`,
    });
  } else {
    await sendEmail(email, 'feePaymentReceived', {
      name: enrollment.details?.name || user?.name,
      programme: payment.metadata?.programme,
      amount: naira(payment.amount),
      balance: enrollment.balanceDue > 0 ? naira(enrollment.balanceDue) : null,
      ref: payment.ref,
      url: `${env.CLIENT_URL}/learn/${enrollment._id}`,
    });
    // Fees may have been the last thing standing between them and a certificate.
    await checkCertificate(enrollment._id).catch((err) => logger.error({ err }, 'Certificate check after payment failed'));
  }
  return enrollment;
}

/**
 * Marks instalments paid from the running total, so any amount (online, or
 * cash at the workshop) settles parts in order and the balance is always fee
 * minus what came in.
 */
export function settleInstalments(enrollment, payment) {
  let covered = 0;
  for (const part of [...enrollment.instalments].sort((a, b) => a.n - b.n)) {
    covered += part.amount;
    if (!part.paidAt && enrollment.amountPaid >= covered) {
      part.paidAt = payment.paidAt || new Date();
      part.ref = payment.ref;
    }
  }
  enrollment.balanceDue = Math.max(0, enrollment.fee - enrollment.amountPaid);
  const next = enrollment.instalments.filter((i) => !i.paidAt).sort((a, b) => a.n - b.n)[0];
  enrollment.nextInstalmentDue = enrollment.balanceDue > 0 ? next?.dueDate : undefined;
}

/** Takes the seat: active enrolment, one more in the cohort, student role, off the waitlist. */
async function activate(enrollment, cohort) {
  const res = await Enrollment.updateOne({ _id: enrollment._id, status: 'pending_payment' }, { $set: { status: 'active', activatedAt: new Date() } });
  enrollment.status = 'active';
  if (!res.modifiedCount) return;
  const updated = await Cohort.findByIdAndUpdate(cohort._id, { $inc: { enrolledCount: 1 }, $pull: { waitlist: enrollment.user } }, { new: true });
  if (updated && updated.enrolledCount >= updated.capacity && updated.status === 'open') await Cohort.updateOne({ _id: cohort._id }, { status: 'full' });
  if (updated && updated.enrolledCount > updated.capacity) logger.warn({ cohort: String(cohort._id) }, 'Cohort is over capacity: two people paid for the last seat');
  await User.updateOne({ _id: enrollment.user }, { $addToSet: { roles: 'student' } });
}

/** Withdrawing frees the seat and tells the first people on the waitlist. */
export async function withdraw(enrollment) {
  if (enrollment.status === 'withdrawn') return enrollment;
  const held = ['active'].includes(enrollment.status);
  enrollment.status = 'withdrawn';
  enrollment.withdrawnAt = new Date();
  await enrollment.save();
  if (held) {
    const cohort = await Cohort.findByIdAndUpdate(enrollment.cohort, { $inc: { enrolledCount: -1 } }, { new: true }).populate('programme', 'title slug').populate('waitlist', 'name email');
    if (cohort?.status === 'full' && cohort.enrolledCount < cohort.capacity) {
      cohort.status = 'open';
      await cohort.save();
    }
    await notifyWaitlist(cohort);
  }
  return enrollment;
}

export async function notifyWaitlist(cohort, count = 3) {
  if (!cohort?.waitlist?.length || cohort.status !== 'open') return 0;
  const people = cohort.waitlist.slice(0, count).filter((u) => u?.email);
  for (const u of people) {
    await sendEmail(u.email, 'waitlistSeat', {
      name: u.name,
      programme: cohort.programme?.title,
      cohort: cohort.name,
      url: `${env.CLIENT_URL}/academy/enrol/${cohort._id}`,
    });
  }
  return people.length;
}
