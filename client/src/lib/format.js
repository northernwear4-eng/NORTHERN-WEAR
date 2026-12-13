const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

/** 45000 → "₦45,000" */
export const formatNaira = (n) => naira.format(Math.round(n || 0));

export const formatDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  d ? new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', ...opts }).format(new Date(d)) : '';

export const firstName = (name = '') => name.trim().split(/\s+/)[0] || '';

/** Time-of-day greeting, with a Hausa touch. */
export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 12) return 'Ina kwana';
  if (h < 17) return 'Barka da rana';
  return 'Barka da yamma';
}

const rtf = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' });
const STEPS = [
  ['year', 365 * 86_400],
  ['month', 30 * 86_400],
  ['week', 7 * 86_400],
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
];
/** "just now", "5 minutes ago", "yesterday", "3 weeks ago". */
export function timeAgo(d, now = Date.now()) {
  if (!d) return '';
  const secs = Math.round((new Date(d).getTime() - now) / 1000);
  if (Math.abs(secs) < 45) return 'just now';
  for (const [unit, size] of STEPS) {
    if (Math.abs(secs) >= size) return rtf.format(Math.round(secs / size), unit);
  }
  return rtf.format(Math.round(secs / 60), 'minute');
}

/** A price range, "₦80,000 – ₦95,000", or one price when both ends meet. */
export const formatNairaRange = ({ low, high }) => (low === high ? formatNaira(low) : `${formatNaira(low)} – ${formatNaira(high)}`);
