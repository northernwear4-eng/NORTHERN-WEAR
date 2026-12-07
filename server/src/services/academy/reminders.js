/**
 * Instalment reminders (daily, 09:00 Kano time): three days before a part is
 * due, on the day, and three days after if it is still unpaid. Each is sent
 * once per instalment, tracked in Enrollment.remindersSent ("2:pre").
 */
import { ACADEMY } from '@northwear/shared/constants';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import { Enrollment, Cohort } from '../../models/index.js';
import { sendEmail } from '../email/mailer.js';
import { kanoDay, addDays } from './schedule.js';

const naira = (n) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const fmt = (d) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' }).format(new Date(d));

export async function sendInstalmentReminders(now = new Date()) {
  const today = kanoDay(now);
  const list = await Enrollment.find({ status: 'active', balanceDue: { $gt: 0 }, nextInstalmentDue: { $lte: addDays(now, 4) } })
    .populate('programme', 'title')
    .populate('user', 'name email');
  let sent = 0;
  for (const e of list) {
    const part = e.instalments.filter((i) => !i.paidAt).sort((a, b) => a.n - b.n)[0];
    if (!part) continue;
    const dueDay = kanoDay(part.dueDate);
    let stage = null;
    if (dueDay === kanoDay(addDays(now, 3))) stage = 'pre';
    else if (dueDay === today) stage = 'due';
    else if (kanoDay(addDays(part.dueDate, 3)) <= today) stage = 'late';
    const key = `${part.n}:${stage}`;
    if (!stage || e.remindersSent.includes(key)) continue;
    // Claim the reminder first so two runs never send it twice.
    const claimed = await Enrollment.updateOne({ _id: e._id, remindersSent: { $ne: key } }, { $push: { remindersSent: key } });
    if (!claimed.modifiedCount) continue;
    await sendEmail(e.details?.email || e.user?.email, 'instalmentReminder', {
      name: e.details?.name || e.user?.name,
      programme: e.programme?.title,
      amount: naira(part.amount),
      due: fmt(part.dueDate),
      stage,
      graceEnds: fmt(addDays(part.dueDate, ACADEMY.GRACE_DAYS)),
      url: `${env.CLIENT_URL}/learn/${e._id}?pay=1`,
    });
    sent += 1;
  }
  if (sent) logger.info({ sent }, 'Instalment reminders sent');
  return sent;
}

/** Daily: cohorts move to "running" on their first day and "completed" after their last. */
export async function updateCohortStatuses(now = new Date()) {
  const started = await Cohort.updateMany({ status: { $in: ['open', 'full'] }, startDate: { $lte: now } }, { status: 'running' });
  const ended = await Cohort.updateMany({ status: 'running', endDate: { $lt: addDays(now, -1) } }, { status: 'completed' });
  return { running: started.modifiedCount, completed: ended.modifiedCount };
}
