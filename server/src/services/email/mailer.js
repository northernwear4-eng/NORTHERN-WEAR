import nodemailer from 'nodemailer';
import env from '../../config/env.js';
import logger from '../../config/logger.js';
import * as templates from './templates.js';

/**
 * Without SMTP settings (development/test) emails are not sent: they are
 * logged, with their links, so you can click through flows locally.
 */
const transport = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });

/** Messages captured in test mode, so tests can read verification links. */
export const outbox = [];

export async function sendEmail(to, templateName, data) {
  const build = templates[templateName];
  if (!build) throw new Error(`Unknown email template: ${templateName}`);
  const { subject, html, text } = build(data);
  try {
    await transport.sendMail({ from: env.MAIL_FROM, to, subject, html, text });
    if (env.isTest) outbox.push({ to, templateName, subject, data });
    if (!env.SMTP_HOST && !env.isTest) {
      logger.info({ to, subject, link: data.url }, '✉️  Email (not sent: SMTP not configured)');
    }
  } catch (err) {
    // Email failure should never break the request that triggered it.
    logger.error({ err, to, templateName }, 'Failed to send email');
  }
}
