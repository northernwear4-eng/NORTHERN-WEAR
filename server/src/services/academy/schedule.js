/**
 * Calendar maths for the academy, all in Kano time (UTC+1, no daylight
 * saving): class sessions, assignment due dates, the instalment schedule and
 * whether a student is behind on fees.
 */
import { ACADEMY, BUSINESS_UTC_OFFSET_MIN } from '@northwear/shared/constants';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const OFFSET = BUSINESS_UTC_OFFSET_MIN * MIN;

const toMinutes = (hhmm = '00:00') => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};
/** 'YYYY-MM-DD' in Kano for a Date. */
export const kanoDay = (date = new Date()) => new Date(new Date(date).getTime() + OFFSET).toISOString().slice(0, 10);
/** Kano wall-clock day + 'HH:MM' → UTC Date. */
export const atKano = (day, hhmm = '00:00') => new Date(Date.parse(`${day}T00:00:00.000Z`) + toMinutes(hhmm) * MIN - OFFSET);
/** A session date is stored as the Kano day at 00:00 UTC, so it is the same everywhere. */
export const sessionKey = (day) => new Date(`${day}T00:00:00.000Z`);
export const addDays = (date, n) => new Date(new Date(date).getTime() + n * DAY);

/** Every class session from `from` to `to` (inclusive days), in order. */
export function sessionsBetween(cohort, from, to) {
  const out = [];
  const first = kanoDay(from);
  const last = kanoDay(to);
  for (let day = first; day <= last; day = kanoDay(addDays(atKano(day, '12:00'), 1))) {
    const dow = new Date(`${day}T00:00:00.000Z`).getUTCDay();
    for (const slot of cohort.schedule || []) {
      if (slot.day === dow) out.push({ day, start: atKano(day, slot.start), end: atKano(day, slot.end) });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** All sessions of the cohort. */
export const allSessions = (cohort) => sessionsBetween(cohort, cohort.startDate, cohort.endDate);

/** The next session that hasn't finished yet, or null after the course. */
export function nextSession(cohort, now = new Date()) {
  const from = new Date(Math.max(now.getTime(), new Date(cohort.startDate).getTime()));
  if (from > new Date(cohort.endDate).getTime() + DAY) return null;
  return sessionsBetween(cohort, from, cohort.endDate).find((s) => s.end > now) || null;
}

/** An assignment is due `dueOffsetDays` after the start of its week, at 23:59 Kano time. */
export function assignmentDue(cohort, assignment) {
  const weekStart = addDays(cohort.startDate, (Math.max(1, assignment.week) - 1) * 7);
  return atKano(kanoDay(addDays(weekStart, assignment.dueOffsetDays ?? 7)), '23:59');
}

/** The current course week (1-based), clamped to the programme length. */
export function currentWeek(cohort, durationWeeks, now = new Date()) {
  const days = Math.floor((now - new Date(cohort.startDate)) / DAY);
  if (days < 0) return 0;
  return Math.min(durationWeeks, Math.floor(days / 7) + 1);
}

/**
 * Splits a fee into instalments. Part 1 is due now (it secures the seat); the
 * rest are spread evenly across the course. Amounts are rounded to ₦500 and
 * the last part absorbs the difference, so the parts always add up.
 */
export function instalmentSchedule({ fee, parts, startDate, durationWeeks, now = new Date() }) {
  const n = Math.max(1, Math.min(6, parts || 1));
  if (n === 1) return [{ n: 1, amount: fee, dueDate: now }];
  const base = Math.round(fee / n / 500) * 500;
  const spacing = (durationWeeks * 7) / n;
  return Array.from({ length: n }, (_, i) => {
    const due = i === 0 ? now : addDays(startDate, Math.round(spacing * i));
    return {
      n: i + 1,
      amount: i === n - 1 ? fee - base * (n - 1) : base,
      dueDate: i === 0 || due < now ? now : atKano(kanoDay(due), '23:59'),
    };
  });
}

/**
 * Where a student stands with fees. During the grace period the workspace
 * only shows a gentle banner; after it, new lessons wait until they pay.
 */
export function billingState(enrollment, now = new Date()) {
  const unpaid = (enrollment.instalments || []).filter((i) => !i.paidAt).sort((a, b) => a.n - b.n);
  const next = unpaid[0] || null;
  const balanceDue = Math.max(0, enrollment.balanceDue || 0);
  const overdue = !!next && balanceDue > 0 && new Date(next.dueDate) < now;
  const daysOverdue = overdue ? Math.floor((now - new Date(next.dueDate)) / DAY) : 0;
  const graceEndsAt = overdue ? addDays(next.dueDate, ACADEMY.GRACE_DAYS) : null;
  return {
    balanceDue,
    next: next ? { n: next.n, amount: next.amount, dueDate: next.dueDate, of: enrollment.instalments.length } : null,
    overdue,
    daysOverdue,
    graceEndsAt,
    limited: overdue && now > graceEndsAt,
  };
}
