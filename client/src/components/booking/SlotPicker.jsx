import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { CalendarX2 } from 'lucide-react';
import { appointmentsApi, qk } from '@/lib/endpoints';
import { Skeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import s from './SlotPicker.module.scss';

const dayName = (date) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const dayNum = (date) => Number(date.slice(8, 10));
const monthName = (date) => new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const longDay = (date) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
const to12h = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

/**
 * Pick a day, then a time. Days come from opening hours and who's working;
 * taken times simply aren't offered. All times are Kano time.
 *   value: ISO start | null   onChange(iso, { date, time })
 */
export function SlotPicker({ type, value, onChange, days = 21, error }) {
  const params = { type, days };
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.slots(params), queryFn: () => appointmentsApi.slots(params), staleTime: 30_000, refetchOnWindowFocus: true });
  const list = data?.days || [];
  const firstOpen = useMemo(() => (data?.days || []).find((d) => d.slots.length)?.date, [data]);
  const selectedDay = value ? list.find((d) => d.slots.some((sl) => sl.start === value))?.date : null;
  const [day, setDay] = useState(selectedDay || null);

  useEffect(() => {
    if (!day && (selectedDay || firstOpen)) setDay(selectedDay || firstOpen);
  }, [day, selectedDay, firstOpen]);

  // If the chosen time was taken by someone else, clear it.
  useEffect(() => {
    if (value && data && !list.some((d) => d.slots.some((sl) => sl.start === value))) onChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (isLoading) {
    return (
      <div className={s.wrap} aria-busy="true">
        <div className={s.days}>
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} width={64} height={76} radius={10} />
          ))}
        </div>
        <Skeleton height={120} radius={10} />
      </div>
    );
  }
  if (isError) {
    return (
      <div className={s.empty}>
        <p>We couldn’t load the diary.</p>
        <Button size="sm" variant="secondary" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!firstOpen) {
    return (
      <div className={s.empty}>
        <CalendarX2 aria-hidden="true" />
        <p>We’re fully booked for the next three weeks. Message us on WhatsApp and we’ll find you a time.</p>
      </div>
    );
  }

  const current = list.find((d) => d.date === day);
  const groups = current
    ? [
        ['Morning', current.slots.filter((sl) => Number(sl.time.slice(0, 2)) < 12)],
        ['Afternoon', current.slots.filter((sl) => Number(sl.time.slice(0, 2)) >= 12)],
      ].filter(([, g]) => g.length)
    : [];

  return (
    <div className={s.wrap}>
      <div className={s.days} role="radiogroup" aria-label="Day">
        {list.map((d) => {
          const full = d.slots.length === 0;
          const on = d.date === day;
          return (
            <button
              key={d.date}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${longDay(d.date)}${!d.open ? ', closed' : full ? ', fully booked' : `, ${d.slots.length} times free`}`}
              disabled={full}
              className={clsx(s.day, on && s.dayOn)}
              onClick={() => setDay(d.date)}
            >
              <span className={s.dow}>{dayName(d.date)}</span>
              <span className={s.num}>{dayNum(d.date)}</span>
              <span className={s.mon}>{!d.open ? 'Closed' : full ? 'Full' : monthName(d.date)}</span>
            </button>
          );
        })}
      </div>

      {current && (
        <div className={s.times}>
          <p className={s.dayTitle}>
            {longDay(current.date)}
            {current.weekday === 5 && <span className={s.friday}> · open after Jumu’ah</span>}
          </p>
          {groups.map(([label, slots]) => (
            <div key={label} className={s.group} role="radiogroup" aria-label={`${label} times`}>
              <p className={s.groupLabel}>{label}</p>
              <div className={s.grid}>
                {slots.map((sl) => (
                  <button key={sl.start} type="button" role="radio" aria-checked={value === sl.start} className={clsx(s.time, value === sl.start && s.timeOn)} onClick={() => onChange(sl.start, { date: current.date, time: sl.time })}>
                    {to12h(sl.time)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <p className={s.tz}>Times are Kano time (WAT).</p>
    </div>
  );
}

export const formatSlot = (iso) =>
  iso ? new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos' }).format(new Date(iso)) : '';
