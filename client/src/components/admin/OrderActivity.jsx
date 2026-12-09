/**
 * Who has an order and what has happened to it, for the workshop.
 *  - HolderLine: each tailor on the work, since when and who put them there.
 *  - ActivityLog: every action on the order, grouped by Kano day, each with
 *    the person and the exact time.
 */
import { useState } from 'react';
import clsx from 'clsx';
import { formatDate, timeAgo } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import s from './OrderActivity.module.scss';

const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' });
const clock = (d) => formatDate(d, { hour: 'numeric', minute: '2-digit' });
const stamp = (d) => formatDate(d, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

function dayLabel(key) {
  const today = dayKey.format(new Date());
  const yesterday = dayKey.format(new Date(Date.now() - 86_400_000));
  if (key === today) return 'Today';
  if (key === yesterday) return 'Yesterday';
  return formatDate(`${key}T12:00:00+01:00`, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** "With Musa Bello since Tue 8 Dec, 10:14 · assigned by Hauwa Garba". */
export function HolderLine({ holders = [] }) {
  if (!holders.length)
    return <p className={s.nobody}>Nobody is on this yet. Choose a tailor below and they’ll get an email and see it on their dashboard.</p>;
  return (
    <ul className={s.holders} aria-label="Who has this order">
      {holders.map((h) => (
        <li key={h.staffId} className={s.holder}>
          <span className={s.avatar} aria-hidden="true">
            {initials(h.name)}
          </span>
          <span>
            <span className={s.holderName}>
              With {h.name}
              {h.title && <span className={s.holderTitle}> · {h.title}</span>}
            </span>
            {h.since ? (
              <span className={s.holderSince}>
                Since <time dateTime={h.since}>{stamp(h.since)}</time> ({timeAgo(h.since)})
                {h.assignedBy && <> · assigned by {h.assignedBy}</>}
              </span>
            ) : (
              <span className={s.holderSince}>Assigned before the activity log began</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

const FIRST = 12;

/** Every action on the order, newest first, grouped by day. */
export function ActivityLog({ items = [] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return <p className={s.nobody}>Nothing has happened to this order yet.</p>;
  const shown = all ? items : items.slice(0, FIRST);
  const days = [];
  for (const it of shown) {
    const key = dayKey.format(new Date(it.at));
    if (days.at(-1)?.key !== key) days.push({ key, items: [] });
    days.at(-1).items.push(it);
  }
  return (
    <div className={s.log}>
      {days.map((d) => (
        <section key={d.key} className={s.day} aria-label={dayLabel(d.key)}>
          <h3 className={s.dayLabel}>{dayLabel(d.key)}</h3>
          <ol className={s.entries}>
            {d.items.map((it, i) => (
              <li key={`${it.at}-${i}`} className={clsx(s.entry, s[`t_${it.type}`])}>
                <time className={s.time} dateTime={it.at} title={stamp(it.at)}>
                  {clock(it.at)}
                </time>
                <span className={s.dot} aria-hidden="true" />
                <div className={s.what}>
                  <p>
                    <strong>{it.by}</strong>
                    {it.actor === 'customer' && <span className={s.tag}>Customer</span>} {lowerFirst(it.text)}
                  </p>
                  {it.detail && <p className={s.detail}>{it.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {items.length > FIRST && (
        <Button size="sm" variant="ghost" onClick={() => setAll((x) => !x)} aria-expanded={all}>
          {all ? 'Show the latest only' : `Show all ${items.length} entries`}
        </Button>
      )}
    </div>
  );
}

/** "Moved it to Cutting" → "moved it to Cutting" (keeps names and stages capitalised). */
const lowerFirst = (t = '') => t.charAt(0).toLowerCase() + t.slice(1);
