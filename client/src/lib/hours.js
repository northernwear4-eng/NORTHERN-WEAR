import { openNow } from '@northwear/shared/hours';

/** "Open now · until 18:00", "Opens tomorrow at 9:00", or null when hours aren't known yet. */
export function openLabel(hours, now = new Date()) {
  if (!hours?.length) return null;
  const s = openNow(hours, now);
  if (s.open) return `Open now · until ${s.closesAt}`;
  if (s.opensNext) return `Closed · opens ${s.opensNext.day === 'today' ? 'today' : s.opensNext.day === 'tomorrow' ? 'tomorrow' : `on ${s.opensNext.day}`} at ${s.opensNext.at}`;
  return 'Closed';
}
