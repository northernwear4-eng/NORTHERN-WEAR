/**
 * The emails an applicant gets as they move through the pipeline. The team
 * can rewrite them in the ATS (stored in the `careers.stageEmails` setting);
 * these are the defaults. Placeholders: {{firstName}}, {{job}}.
 */
import { Setting } from '../../models/index.js';
import { getSetting, clearSettingsCache } from '../settings.js';

export const STAGE_EMAIL_KEYS = ['shortlisted', 'practical_test', 'interview', 'offer', 'hired', 'rejected'];

export const DEFAULT_STAGE_EMAILS = {
  shortlisted: {
    subject: 'Your application for {{job}}: you’re through to the next round',
    body: 'Sannu {{firstName}},\n\nThank you for applying for {{job}}. We’ve looked through your portfolio and we’d like to take things further.\n\nWe’ll be in touch shortly about the next step. You can follow your application from your North Wear account at any time.',
  },
  practical_test: {
    subject: 'A practical test for {{job}}',
    body: 'Sannu {{firstName}},\n\nWe’d like to see you at the bench. The practical test is relaxed: a short piece of work in our workshop, with our tools, so we can see how you work.\n\nWe’ll send the date and time separately. If it doesn’t suit, just reply and we’ll find another.',
  },
  interview: {
    subject: 'Let’s talk: interview for {{job}}',
    body: 'Sannu {{firstName}},\n\nWe’d like to meet you for a conversation about {{job}}: your work, what you want to learn and how we run the workshop.\n\nWe’ll send the date and time separately. Bring any pieces you’re proud of.',
  },
  offer: {
    subject: 'An offer from North Wear',
    body: 'Sannu {{firstName}},\n\nWe’re delighted to offer you the role of {{job}}. Someone from the team will call you to go through the details and agree a start date.\n\nCongratulations. We’re looking forward to working with you.',
  },
  hired: {
    subject: 'Welcome to North Wear, {{firstName}}',
    body: 'Sannu {{firstName}},\n\nIt’s official: welcome to the team. Your North Wear account now opens the staff area, and we’ll see you at the workshop on your first day.\n\nBarka da zuwa.',
  },
  rejected: {
    subject: 'Your application for {{job}}',
    body: 'Sannu {{firstName}},\n\nThank you for applying for {{job}}, and for the time you put into your portfolio. We’ve decided not to take your application further this time.\n\nWe keep good portfolios on file and will be in touch if a better-suited role opens. We hope you’ll apply again.',
  },
};

export async function getStageEmails() {
  const saved = await getSetting('careers.stageEmails', {});
  return Object.fromEntries(STAGE_EMAIL_KEYS.map((k) => [k, { ...DEFAULT_STAGE_EMAILS[k], ...(saved?.[k] || {}) }]));
}

export async function saveStageEmails(value) {
  await Setting.findOneAndUpdate({ key: 'careers.stageEmails' }, { $set: { value } }, { upsert: true });
  clearSettingsCache();
}

const fill = (s, vars) => s.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k) => vars[k] ?? '');

/** → { subject, paragraphs } with placeholders filled in, or null if no email for this stage. */
export async function renderStageEmail(stage, { name, job }) {
  if (!STAGE_EMAIL_KEYS.includes(stage)) return null;
  const t = (await getStageEmails())[stage];
  const vars = { firstName: (name || '').trim().split(/\s+/)[0] || 'there', job: job || 'a role at North Wear' };
  return { subject: fill(t.subject, vars), paragraphs: fill(t.body, vars).split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) };
}
