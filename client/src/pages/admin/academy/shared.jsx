/**
 * Bits every academy admin screen shares: status tones, Kano dates, the
 * one-item-per-line field, and a single "refresh everything academy" call.
 */
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Textarea } from '@/components/ui';

export const COHORT_TONE = { open: 'success', full: 'gold', running: 'accent', completed: 'neutral' };
export const ENROL_TONE = { active: 'success', completed: 'gold', withdrawn: 'outline', pending_payment: 'neutral' };
export const SUB_TONE = { submitted: 'gold', graded: 'success', resubmit: 'outline' };

/** Today in Kano as YYYY-MM-DD. */
export const kanoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());

/** Cohort dates are stored as midnight UTC of the Kano day. */
export const isoDay = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

/** Adds whole days to a YYYY-MM-DD string. */
export const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** "3 days" / "today" for how long work has been waiting. */
export function waitingFor(date, now = Date.now()) {
  const days = Math.floor((now - new Date(date).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

/** Invalidates every academy query, admin and public, after a change. */
export function useAcademyRefresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['admin', 'academy'] });
    qc.invalidateQueries({ queryKey: ['public'] });
    qc.invalidateQueries({ queryKey: ['academy'] });
  };
}

/**
 * A textarea that edits a list, one item per line. Keeps its own text so
 * blank lines survive while typing; the form only ever sees clean items.
 */
export function LinesField({ value = [], onChange, ...rest }) {
  const [text, setText] = useState(() => value.join('\n'));
  // Pick up a reset from outside (e.g. after save) without clobbering typing.
  useEffect(() => {
    const clean = text.split('\n').map((l) => l.trim()).filter(Boolean);
    if (clean.join('\n') !== value.join('\n')) setText(value.join('\n'));
  }, [value.join('\n')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Textarea
      {...rest}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.split('\n').map((l) => l.trim()).filter(Boolean));
      }}
    />
  );
}
