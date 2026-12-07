/**
 * Background jobs on Agenda (stored in MongoDB, so they survive restarts).
 * When Agenda isn't running (tests, or JOBS_ENABLED=false) jobs run inline in
 * this process, so every flow still works end to end.
 */
import { Agenda } from 'agenda';
import logger from '../../config/logger.js';
import { TryOnJob } from '../../models/index.js';
import { runTryOnJob } from '../tryon/worker.js';
import { cleanupExpired } from '../tryon/cleanup.js';
import { reconcilePayments } from '../payments/reconcile.js';
import { sendDueReminders } from '../appointments.js';
import { sendMeasurementReminders } from '../orders/reminders.js';
import { sendInstalmentReminders, updateCohortStatuses } from '../academy/reminders.js';

const handlers = {
  'tryon:run': ({ jobId }) => runTryOnJob(jobId),
  'tryon:cleanup': () => cleanupExpired(),
  'payments:reconcile': () => reconcilePayments(),
  'appointments:reminders': () => sendDueReminders(),
  'orders:measurement-reminders': () => sendMeasurementReminders(),
  'academy:instalment-reminders': () => sendInstalmentReminders(),
  'academy:cohort-status': () => updateCohortStatuses(),
};

let agenda = null;

export async function startJobs(mongoUri) {
  // Agenda opens its own database connection. Without the callback below, Agenda 5 throws a
  // failed connection (say, one Atlas host timing out) straight out of the driver and takes
  // the whole API down. With it, this start-up fails instead: the caller logs it, jobs keep
  // running inline (see enqueue), and the site stays up.
  let instance;
  const ready = new Promise((resolve, reject) => {
    instance = new Agenda({ db: { address: mongoUri, collection: 'agendaJobs' }, processEvery: '3 seconds', defaultConcurrency: 5, maxConcurrency: 10 }, (err) => {
      if (err) reject(err);
    });
    instance.once('ready', resolve);
  });
  instance.on('error', (err) => logger.error({ err }, 'Background job store error'));
  for (const [name, fn] of Object.entries(handlers)) {
    // Agenda 5 signature: define(name, options, processor)
    instance.define(name, { concurrency: name === 'tryon:run' ? 5 : 1, lockLifetime: 5 * 60 * 1000 }, async (job) => fn(job.attrs.data || {}));
  }
  instance.on('fail', (err, job) => logger.error({ err, job: job.attrs.name }, 'Background job failed'));
  await ready;
  agenda = instance;
  await agenda.start();
  await agenda.every('0 3 * * *', 'tryon:cleanup', {}, { timezone: 'Africa/Lagos' });
  await agenda.every('*/5 * * * *', 'payments:reconcile');
  await agenda.every('*/10 * * * *', 'appointments:reminders');
  await agenda.every('0 10 * * *', 'orders:measurement-reminders', {}, { timezone: 'Africa/Lagos' });
  await agenda.every('0 9 * * *', 'academy:instalment-reminders', {}, { timezone: 'Africa/Lagos' });
  await agenda.every('5 0 * * *', 'academy:cohort-status', {}, { timezone: 'Africa/Lagos' });
  await recoverStuckJobs();
  logger.info('Background jobs started');
  return agenda;
}

export async function stopJobs() {
  if (agenda) await agenda.stop();
  agenda = null;
}

export async function enqueue(name, data = {}) {
  if (agenda) return agenda.now(name, data);
  setImmediate(() => Promise.resolve(handlers[name](data)).catch((err) => logger.error({ err, name }, 'Inline job failed')));
  return null;
}

/** After a crash or restart: requeue recent unfinished try-ons, fail old ones. */
async function recoverStuckJobs() {
  const recent = new Date(Date.now() - 10 * 60 * 1000);
  const stale = await TryOnJob.updateMany(
    { status: { $in: ['queued', 'processing'] }, updatedAt: { $lt: recent } },
    { $set: { status: 'failed', error: { code: 'TIMEOUT', message: 'Interrupted by a server restart' } } }
  );
  const stuck = await TryOnJob.find({ status: 'processing', updatedAt: { $gte: recent } }, '_id').lean();
  if (stuck.length) await TryOnJob.updateMany({ _id: { $in: stuck.map((j) => j._id) } }, { $set: { status: 'queued' } });
  const queued = await TryOnJob.find({ status: 'queued' }, '_id').lean();
  for (const j of queued) await enqueue('tryon:run', { jobId: String(j._id) });
  if (stale.modifiedCount || queued.length) logger.info({ failed: stale.modifiedCount, requeued: queued.length }, 'Recovered unfinished try-ons');
}
