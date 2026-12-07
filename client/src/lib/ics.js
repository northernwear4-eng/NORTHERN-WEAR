/**
 * "Add to calendar": a standard .ics file every calendar app understands
 * (Google, Apple, Outlook), generated on the device.
 */
const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => `\\${c}`);

const vevent = ({ uid, title, start, end, location, description, url, rrule, alarm = '-PT2H' }) =>
  [
    'BEGIN:VEVENT',
    `UID:${uid}@northwear.ng`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(title)}`,
    location ? `LOCATION:${esc(location)}` : null,
    description ? `DESCRIPTION:${esc(description)}` : null,
    url ? `URL:${url}` : null,
    rrule ? `RRULE:${rrule}` : null,
    'BEGIN:VALARM',
    `TRIGGER:${alarm}`,
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'END:VALARM',
    'END:VEVENT',
  ].filter(Boolean);

/** One event, or several (e.g. each weekly class of a cohort, repeating with an RRULE). */
export function buildIcs(events) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//North Wear//Bookings//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...[].concat(events).flatMap(vevent), 'END:VCALENDAR'].join('\r\n');
}

/** Weekly repeat until a date, in the form calendars expect. */
export const weeklyUntil = (until) => `FREQ=WEEKLY;UNTIL=${stamp(until)}`;

export function downloadIcs(events, filename = 'north-wear-appointment.ics') {
  const blob = new Blob([buildIcs(events)], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** From an appointment as the API returns it. */
export const appointmentIcs = (a) => ({
  uid: a.id,
  title: `North Wear: ${a.typeLabel}`,
  start: a.start,
  end: a.end,
  location: a.type === 'home_visit' ? [a.address?.line1, a.address?.city].filter(Boolean).join(', ') : a.location,
  description: [a.staff?.name ? `With ${a.staff.name}` : null, a.order?.orderNo ? `Order ${a.order.orderNo}` : null, 'Need to change it? Message us on WhatsApp.'].filter(Boolean).join('\n'),
  url: `${window.location.origin}/account/appointments`,
});
