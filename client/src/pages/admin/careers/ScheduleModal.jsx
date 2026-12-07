import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { APPOINTMENT_DURATIONS } from '@northwear/shared/constants';
import { adminCareersApi, qk } from '@/lib/endpoints';
import { firstName } from '@/lib/format';
import { Button, Modal, RadioCards, Skeleton, Textarea } from '@/components/ui';
import a from '../admin.module.scss';
import s from './careersAdmin.module.scss';

const TYPES = [
  { value: 'practical_test', label: 'Practical test', description: 'A morning at the bench on a set piece.' },
  { value: 'interview', label: 'Interview', description: 'A conversation with the team.' },
];
const dayLabel = (d) => new Intl.DateTimeFormat('en-NG', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

/**
 * Books a practical test or interview in the same calendar as fittings, so
 * it lands on a free member of staff and the usual reminders go out.
 */
export function ScheduleModal({ app, onClose, onDone }) {
  const open = !!app;
  const [type, setType] = useState('practical_test');
  const [day, setDay] = useState(null);
  const [start, setStart] = useState(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    // Default to the next step for where they are.
    setType(['interview', 'offer'].includes(app.status) || app.status === 'practical_test' ? 'interview' : 'practical_test');
    setDay(null);
    setStart(null);
    setNotes('');
  }, [open, app?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const params = { type, days: 14 };
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminInterviewSlots(params), queryFn: () => adminCareersApi.slots(params), enabled: open });
  const days = (data?.days || []).filter((d) => d.slots.length);
  const current = days.find((d) => d.date === day) || days[0];

  const submit = async () => {
    if (!start) return;
    setBusy(true);
    try {
      const detail = await adminCareersApi.schedule(app.id, { type, start, notes: notes.trim() || undefined });
      onDone?.(detail);
      toast.success(`${TYPES.find((t) => t.value === type).label} booked`, { description: `${firstName(app.details?.name || app.name)} has been emailed the time and place.` });
      onClose();
    } catch (err) {
      toast.error(err.message);
      if (err.code === 'SLOT_TAKEN') {
        setStart(null);
        refetch();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Schedule ${firstName(app?.details?.name || app?.name || '')}`}
      description="Times come from the staff calendar, the same one used for fittings."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={!start}>
            Book and email them
          </Button>
        </>
      }
    >
      <div className={s.schedule}>
        <RadioCards
          name="kind"
          legend="What is it?"
          columns={2}
          size="sm"
          value={type}
          onChange={(v) => {
            setType(v);
            setStart(null);
            setDay(null);
          }}
          options={TYPES.map((t) => ({ ...t, meta: `${APPOINTMENT_DURATIONS[t.value]} min` }))}
        />
        {isLoading && <Skeleton height={140} radius={12} />}
        {isError && (
          <p className={a.muted}>
            We couldn’t load the calendar. <button type="button" onClick={() => refetch()}>Try again</button>
          </p>
        )}
        {data && !days.length && <p className={a.muted}>No free times in the next two weeks. Check staff hours under Staff.</p>}
        {current && (
          <>
            <div className={s.dayChips} role="radiogroup" aria-label="Day">
              {days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  role="radio"
                  aria-checked={current.date === d.date}
                  onClick={() => {
                    setDay(d.date);
                    setStart(null);
                  }}
                >
                  {dayLabel(d.date)}
                </button>
              ))}
            </div>
            <div className={s.timeGrid} role="radiogroup" aria-label={`Times on ${dayLabel(current.date)}`}>
              {current.slots.map((t) => (
                <button key={t.start} type="button" role="radio" aria-checked={start === t.start} onClick={() => setStart(t.start)}>
                  {t.time}
                </button>
              ))}
            </div>
          </>
        )}
        <Textarea label="Note for them" optional rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="e.g. Bring two finished pieces and your own scissors." />
      </div>
    </Modal>
  );
}
