import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CheckCheck, QrCode, Users } from 'lucide-react';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { dayMonth } from '@/lib/academy';
import { Avatar, Badge, Button, EmptyState, Input, Modal, Skeleton } from '@/components/ui';
import { QrScanner } from './QrScanner';
import { addDays, isoDay, kanoToday, useAcademyRefresh } from './shared';
import s from './academyAdmin.module.scss';

/** The last few class days (by the timetable) up to today, newest first. */
function recentClassDays(cohort, today, count = 6) {
  const days = new Set((cohort.schedule || []).map((x) => Number(x.day)));
  const start = isoDay(cohort.startDate);
  const end = isoDay(cohort.endDate);
  const out = [];
  let d = today < end ? today : end;
  for (let i = 0; i < 120 && out.length < count && d >= start; i++) {
    if (days.has(new Date(`${d}T00:00:00Z`).getUTCDay())) out.push(d);
    d = addDays(d, -1);
  }
  return out;
}

/**
 * Today's register. Tick students off, or open the scanner and let them show
 * their pass at the door. Scans save instantly; ticks save with one button.
 */
export function AttendanceSheet({ cohort }) {
  const today = kanoToday();
  const classDays = useMemo(() => recentClassDays(cohort, today), [cohort, today]);
  const chips = classDays.includes(today) ? classDays : [today, ...classDays].slice(0, 6);
  // Open on the latest class: today if there's one, otherwise the last session held.
  const [date, setDate] = useState(classDays[0] || today);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();
  const refresh = useAcademyRefresh();

  const { data: sheet, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminAttendance(cohort.id, date), queryFn: () => adminAcademyApi.attendance(cohort.id, date) });

  // Local ticks, compared with what the server has, so we know what's unsaved.
  const [marks, setMarks] = useState({});
  const [base, setBase] = useState({});
  const loadedFor = useRef(null);
  useEffect(() => {
    if (!sheet || loadedFor.current === sheet.date) return;
    loadedFor.current = sheet.date;
    const m = Object.fromEntries(sheet.students.map((st) => [st.enrollment, st.present]));
    setMarks(m);
    setBase(m);
  }, [sheet]);

  const changed = Object.keys(marks).filter((k) => marks[k] !== base[k]).length;
  const present = Object.values(marks).filter(Boolean).length;

  const changeDate = (d) => {
    if (changed && !window.confirm('You have unsaved ticks on this day. Leave them?')) return;
    loadedFor.current = null;
    setDate(d);
  };

  const save = async () => {
    setSaving(true);
    try {
      const fresh = await adminAcademyApi.saveAttendance(cohort.id, { date, records: Object.entries(marks).map(([enrollment, p]) => ({ enrollment, present: p })) });
      qc.setQueryData(qk.adminAttendance(cohort.id, date), fresh);
      const m = Object.fromEntries(fresh.students.map((st) => [st.enrollment, st.present]));
      setMarks(m);
      setBase(m);
      refresh();
      toast.success(`Register saved: ${Object.values(m).filter(Boolean).length} of ${fresh.students.length} present.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const onCode = async (code) => {
    try {
      const res = await adminAcademyApi.scan(cohort.id, { code, date });
      setMarks((m) => ({ ...m, [res.enrollment]: true }));
      setBase((b) => ({ ...b, [res.enrollment]: true }));
      qc.setQueryData(qk.adminAttendance(cohort.id, date), res.sheet);
      return { ok: true, message: res.already ? `${res.name} was already marked` : `${res.name}, present` };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  };

  const methodOf = Object.fromEntries((sheet?.students || []).map((st) => [st.enrollment, st]));

  return (
    <div>
      <div className={s.sheetTools}>
        <Input label="Class day" type="date" value={date} max={today} onChange={(e) => e.target.value && changeDate(e.target.value)} />
        <Button iconLeft={<QrCode size={16} />} onClick={() => setScanning(true)} disabled={!sheet?.students.length}>
          Scan passes
        </Button>
        <Button
          variant="secondary"
          iconLeft={<CheckCheck size={16} />}
          disabled={!sheet?.students.length}
          onClick={() => setMarks(Object.fromEntries(Object.keys(marks).map((k) => [k, true])))}
        >
          Everyone’s here
        </Button>
      </div>
      <div className={s.dayChips} role="group" aria-label="Recent class days">
        {chips.map((d) => (
          <button key={d} type="button" aria-pressed={d === date} onClick={() => changeDate(d)}>
            {d === today ? 'Today' : dayMonth(`${d}T12:00:00Z`)}
          </button>
        ))}
      </div>

      {sheet && !sheet.isClassDay && <p className={s.sheetNote}>There’s no class on this day in the timetable. You can still take a register, for a make-up session say.</p>}

      {isLoading && <Skeleton height={300} radius={12} />}
      {isError && <EmptyState compact title="We couldn’t load the register" action={<Button size="sm" onClick={() => refetch()}>Try again</Button>} />}
      {sheet && !sheet.students.length && <EmptyState compact icon={<Users />} title="No students on this cohort yet" />}
      {sheet?.students.length > 0 && (
        <>
          <ul className={s.sheet} aria-label={`Register for ${date}`}>
            {sheet.students.map((st) => {
              const on = !!marks[st.enrollment];
              const via = methodOf[st.enrollment];
              return (
                <li key={st.enrollment}>
                  <label className={s.mark} data-present={on || undefined}>
                    <Avatar src={st.avatarUrl} name={st.name} size={36} />
                    <span className={s.markName}>
                      <strong>{st.name}</strong>
                      <small>
                        {marks[st.enrollment] !== base[st.enrollment]
                          ? 'Not saved yet'
                          : via?.present
                            ? `${via.method === 'qr' ? 'Scanned' : 'Ticked'}${via.at ? ` at ${new Date(via.at).toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' })}` : ''}`
                            : sheet.recorded
                              ? 'Absent'
                              : 'Not marked'}
                      </small>
                    </span>
                    <span className={s.switch}>
                      <input type="checkbox" checked={on} onChange={(e) => setMarks((m) => ({ ...m, [st.enrollment]: e.target.checked }))} aria-label={`${st.name} present`} />
                      <span aria-hidden="true" />
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className={s.saveBar}>
            <p>
              <strong>{present}</strong> of {sheet.students.length} present{' '}
              {changed > 0 && (
                <Badge tone="gold" size="sm">
                  {changed} unsaved
                </Badge>
              )}
            </p>
            <Button onClick={save} loading={saving} disabled={!changed && sheet.recorded}>
              Save register
            </Button>
          </div>
        </>
      )}

      <Modal open={scanning} onClose={() => setScanning(false)} title="Scan attendance passes" description={`Marking ${date === today ? 'today' : dayMonth(`${date}T12:00:00Z`)}. Each scan saves on its own.`}>
        {scanning && <QrScanner onCode={onCode} />}
      </Modal>
    </div>
  );
}
