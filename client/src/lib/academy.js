/**
 * Academy formatting shared by the public pages, the workspace and admin:
 * class schedules, cohort dates, seats and the calendar file for a cohort.
 * All times are Kano time (UTC+1, no daylight saving).
 */
import { WEEKDAY_LABELS } from '@northwear/shared/constants';
import { weeklyUntil } from './ics';

const TZ = 'Africa/Lagos';
const short = (i) => WEEKDAY_LABELS[i].slice(0, 3);

/** "Mon & Wed, 09:00–12:00 · Fri, 09:00–11:00": days that share hours are grouped. */
export function formatSchedule(schedule = []) {
  const groups = new Map();
  for (const s of [...schedule].sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7))) {
    const key = `${s.start}–${s.end}`;
    groups.set(key, [...(groups.get(key) || []), s.day]);
  }
  return [...groups.entries()]
    .map(([time, days]) => `${days.map(short).join(days.length === 2 ? ' & ' : ', ')}, ${time}`)
    .join(' · ');
}

const fmt = (d, opts) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts }).format(new Date(d));

/** "11 Jan – 7 Mar 2027" (or across years: "30 Nov 2026 – 10 Jan 2027"). */
export function cohortDates(c) {
  if (!c?.startDate) return '';
  const sameYear = fmt(c.startDate, { year: 'numeric' }) === fmt(c.endDate, { year: 'numeric' });
  return `${fmt(c.startDate, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })} – ${fmt(c.endDate, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export const longDate = (d) => (d ? fmt(d, { day: 'numeric', month: 'long', year: 'numeric' }) : '');
export const dayMonth = (d) => (d ? fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }) : '');
export const timeOf = (d) => fmt(d, { hour: '2-digit', minute: '2-digit', hour12: false });

/** "Starts in 5 days", "Starts tomorrow", "Started". */
export function startsIn(date, now = Date.now()) {
  const days = Math.ceil((new Date(date) - now) / 86_400_000);
  if (days > 1) return `Starts in ${days} days`;
  if (days === 1) return 'Starts tomorrow';
  if (days === 0) return 'Starts today';
  return 'Started';
}

/** Seats wording that stays calm: only urgent when it really is. */
export function seatsText(c) {
  if (!c) return '';
  if (c.status === 'full' || c.seatsLeft <= 0) return 'Full · waitlist open';
  if (c.seatsLeft <= 3) return `Only ${c.seatsLeft} seat${c.seatsLeft === 1 ? '' : 's'} left`;
  return `${c.seatsLeft} of ${c.capacity} seats left`;
}

/** Kano wall-clock day + 'HH:MM' → Date. */
const atKano = (day, hhmm) => new Date(`${day}T${hhmm}:00+01:00`);
const kanoDay = (d) => new Date(new Date(d).getTime() + 3_600_000).toISOString().slice(0, 10);

/** The cohort's classes as repeating calendar events: one per weekly slot. */
export function cohortIcs(cohort, programme) {
  const startDay = kanoDay(cohort.startDate);
  const startDow = new Date(`${startDay}T00:00:00Z`).getUTCDay();
  const until = atKano(kanoDay(cohort.endDate), '23:59');
  return (cohort.schedule || []).map((slot, i) => {
    const offset = (slot.day - startDow + 7) % 7;
    const day = new Date(Date.parse(`${startDay}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
    return {
      uid: `${cohort.id}-${i}`,
      title: `${programme.title} (North Wear Academy)`,
      start: atKano(day, slot.start),
      end: atKano(day, slot.end),
      location: cohort.location,
      description: `${cohort.name}. Your workspace: ${window.location.origin}/account/learning`,
      rrule: weeklyUntil(until),
      alarm: '-PT1H',
    };
  });
}

export const EXPERIENCE_OPTIONS = [
  { value: 'none', label: 'I’m new to sewing', description: 'Never used a machine, or only a little at home' },
  { value: 'some', label: 'I sew a little', description: 'I can sew simple things for myself or family' },
  { value: 'professional', label: 'I sew for customers', description: 'I already take orders' },
];

/** LinkedIn's "Add licence or certification" link, pre-filled. */
export function linkedInCertUrl(cert) {
  const issued = new Date(cert.issuedAt);
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: cert.programme,
    organizationName: 'North Wear Academy',
    issueYear: String(issued.getFullYear()),
    issueMonth: String(issued.getMonth() + 1),
    certUrl: `${window.location.origin}/verify/${cert.certNo}`,
    certId: cert.certNo,
  });
  return `https://www.linkedin.com/profile/add?${params}`;
}
