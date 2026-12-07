/** Small helpers shared by the careers pages, the applicant tracker and the ATS. */
import { APPLICATION_STAGE_HINTS, APPLICATION_STATUS_LABELS } from '@northwear/shared/constants';
import { siteOrigin } from './origin';

export const TALENT_POOL = 'talent-pool';

/** "Closes in 5 days", "Closes tomorrow", or null when there's no deadline. */
export function closesText(closesAt, now = Date.now()) {
  if (!closesAt) return null;
  const at = new Date(closesAt).getTime();
  if (at <= now) return 'Closed';
  // Calendar days in Kano (UTC+1), so "today" means today, not "within 24 hours".
  const kanoDay = (t) => Math.floor((t + 3_600_000) / 86_400_000);
  const days = kanoDay(at) - kanoDay(now);
  if (days === 0) return 'Closes today';
  if (days === 1) return 'Closes tomorrow';
  if (days <= 21) return `Closes in ${days} days`;
  return `Closes ${new Date(closesAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' })}`;
}

/** "2 days ago" style, for "Posted …" and "Applied …". */
export function ago(date, now = Date.now()) {
  const mins = Math.round((now - new Date(date).getTime()) / 60_000);
  if (mins < 60) return mins <= 1 ? 'just now' : `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return hours === 1 ? 'an hour ago' : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(date).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
}

export const shortDate = (d) => (d ? new Date(d).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' }) : '');

/** Words for where an application stands, from the applicant's side. */
export function statusLine(app) {
  if (app.status === 'rejected') return 'We’ve gone with other applicants this time. Your portfolio stays on file and we’ll look at it again when a new role opens.';
  if (app.status === 'hired') return 'Welcome to the team. Check your email for your first day.';
  return APPLICATION_STAGE_HINTS[app.status] || '';
}

export const statusLabel = (s) => APPLICATION_STATUS_LABELS[s] || s;

/** A JobPosting for search engines (schema.org). */
export function jobPostingLd(job, { origin = siteOrigin() } = {}) {
  const typeMap = { full_time: 'FULL_TIME', part_time: 'PART_TIME', contract: 'CONTRACTOR', apprenticeship: 'INTERN' };
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: [job.summary, job.description, ...(job.responsibilities || []).map((r) => `• ${r}`), ...(job.requirements || []).map((r) => `• ${r}`)].filter(Boolean).join('\n'),
    datePosted: job.postedAt,
    employmentType: typeMap[job.type] || 'OTHER',
    hiringOrganization: { '@type': 'Organization', name: 'North Wear', sameAs: origin || undefined },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: job.location, addressRegion: 'Kano', addressCountry: 'NG' } },
    directApply: true,
    url: origin ? `${origin}/careers/${job.slug}` : undefined,
  };
  if (job.closesAt) ld.validThrough = job.closesAt;
  if (job.skills?.length) ld.skills = job.skills.join(', ');
  return ld;
}

/** The draft key for an application (one per role, plus the talent pool). */
export const applyDraftKey = (slug) => `apply:${String(slug).slice(0, 70)}`;
