/**
 * Opening hours, stored as [{ day: 0–6 (Sunday first), open: 'HH:MM', close: 'HH:MM' }]
 * with closed days left out. Shared by the site footer, the contact page,
 * emails and the LocalBusiness structured data.
 */
import { WEEKDAYS } from './constants.js';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // people read the week from Monday

/** "09:00" → "9:00", "14:30" → "14:30" (24-hour, as signs in Kano read). */
export const shortTime = (t) => t.replace(/^0(\d)/, '$1');

/**
 * Groups days that share the same hours:
 * [['Monday – Thursday', '9:00 – 18:00'], ['Friday', '14:30 – 18:00'], ['Sunday', 'Closed']]
 */
export function groupHours(hours = []) {
  const byDay = new Map(hours.map((h) => [h.day, h]));
  const rows = [];
  for (const day of ORDER) {
    const h = byDay.get(day);
    const label = h ? `${shortTime(h.open)} – ${shortTime(h.close)}` : 'Closed';
    const last = rows.at(-1);
    if (last && last.label === label && ORDER.indexOf(day) === ORDER.indexOf(last.to) + 1) last.to = day;
    else rows.push({ from: day, to: day, label });
  }
  return rows.map((r) => [r.from === r.to ? WEEKDAYS[r.from] : `${WEEKDAYS[r.from]} – ${WEEKDAYS[r.to]}`, r.label]);
}

/** One line for emails: "Monday – Thursday 9:00 – 18:00, Friday 14:30 – 18:00, …" (closed days left out). */
export const hoursSentence = (hours) =>
  groupHours(hours)
    .filter(([, l]) => l !== 'Closed')
    .map(([d, l]) => `${d} ${l}`)
    .join(', ');

/** schema.org openingHoursSpecification for LocalBusiness JSON-LD. */
export const openingHoursSpec = (hours = []) =>
  hours.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: `https://schema.org/${WEEKDAYS[h.day]}`, opens: h.open, closes: h.close }));

/** Is the workshop open at this moment (Kano time)? Returns { open, closesAt?, opensNext? }. */
export function openNow(hours = [], now = new Date()) {
  const lagos = new Date(now.getTime() + 60 * 60 * 1000); // WAT, no daylight saving
  const day = lagos.getUTCDay();
  const hm = `${String(lagos.getUTCHours()).padStart(2, '0')}:${String(lagos.getUTCMinutes()).padStart(2, '0')}`;
  const today = hours.find((h) => h.day === day);
  if (today && hm >= today.open && hm < today.close) return { open: true, closesAt: shortTime(today.close) };
  for (let i = 0; i < 7; i++) {
    const d = (day + i) % 7;
    const h = hours.find((x) => x.day === d);
    if (h && (i > 0 || hm < h.open)) return { open: false, opensNext: { day: i === 0 ? 'today' : i === 1 ? 'tomorrow' : WEEKDAYS[d], at: shortTime(h.open) } };
  }
  return { open: false };
}
