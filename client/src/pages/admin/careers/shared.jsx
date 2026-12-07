/**
 * Bits the recruitment screens share: the pipeline columns, status tones,
 * the rating stars, and one call that refreshes everything careers.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Handshake, Hammer, Inbox, Star, UserCheck, XCircle } from 'lucide-react';
import { APPLICATION_STAGES, APPLICATION_STATUS_LABELS } from '@northwear/shared/constants';
import { qk } from '@/lib/endpoints';
import s from './careersAdmin.module.scss';

export const STAGE_ICONS = { applied: Inbox, shortlisted: Star, practical_test: Hammer, interview: CalendarCheck, offer: Handshake, hired: UserCheck, rejected: XCircle };

export const PIPELINE_COLUMNS = [
  ...APPLICATION_STAGES.map((id) => ({ id, label: APPLICATION_STATUS_LABELS[id], icon: STAGE_ICONS[id], ...(id === 'hired' ? { note: 'Last 60 days', muted: true } : {}) })),
  { id: 'rejected', label: APPLICATION_STATUS_LABELS.rejected, icon: STAGE_ICONS.rejected, note: 'Last 60 days', muted: true },
];

export const STATUS_TONE = { applied: 'neutral', shortlisted: 'accent', practical_test: 'accent', interview: 'accent', offer: 'gold', hired: 'success', rejected: 'outline' };

/** Invalidates every careers query, admin and public, after a change. */
export function useCareersRefresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['admin', 'careers'] });
    qc.invalidateQueries({ queryKey: ['public', 'jobs'] });
    qc.invalidateQueries({ queryKey: ['public', 'job'] });
    qc.invalidateQueries({ queryKey: qk.adminStats });
  };
}

/** Read-only stars for a card. */
export function StarsView({ value, size = 12 }) {
  if (!value) return null;
  return (
    <span className={s.starsView} role="img" aria-label={`Rated ${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} aria-hidden="true" data-on={n <= value || undefined} />
      ))}
    </span>
  );
}

/** A 0–5 rating you can set with a click or the arrow keys (radio group semantics). */
export function StarsInput({ value = 0, onChange, disabled }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className={s.starsInput} role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          tabIndex={value === n || (!value && n === 1) ? 0 : -1}
          disabled={disabled}
          onMouseEnter={() => setHover(n)}
          onClick={() => onChange(value === n ? 0 : n)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
              e.preventDefault();
              onChange(Math.min(5, (value || 0) + 1));
              e.currentTarget.parentElement.children[Math.min(4, value)]?.focus();
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
              e.preventDefault();
              onChange(Math.max(1, (value || 1) - 1));
              e.currentTarget.parentElement.children[Math.max(0, value - 2)]?.focus();
            }
          }}
        >
          <Star size={20} aria-hidden="true" data-on={n <= shown || undefined} />
        </button>
      ))}
    </div>
  );
}

/** "3d" in a column, so stale cards stand out. */
export function daysIn(date, now = Date.now()) {
  const d = Math.floor((now - new Date(date).getTime()) / 86_400_000);
  return d <= 0 ? 'today' : `${d}d`;
}
