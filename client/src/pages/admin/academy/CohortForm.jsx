import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { cohortInput } from '@northwear/shared/schemas';
import { COHORT_STATUS, COHORT_STATUS_LABELS, WEEKDAY_LABELS } from '@northwear/shared/constants';
import { adminAcademyApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { Button, IconButton, Input, Select } from '@/components/ui';
import { addDays, isoDay } from './shared';
import c from '../catalogue/catalogueAdmin.module.scss';
import s from './academyAdmin.module.scss';

const DAYS = [1, 2, 3, 4, 5, 6, 0]; // Monday first, as the workshop plans its week

const toForm = (co, programmeId) => ({
  programme: co?.programme?.id || co?.programme || programmeId || '',
  name: co?.name || '',
  startDate: isoDay(co?.startDate),
  endDate: isoDay(co?.endDate),
  schedule: co?.schedule?.length ? co.schedule : [{ day: 6, start: '10:00', end: '14:00' }],
  location: co?.location || 'North Wear Workshop, Kano',
  capacity: co?.capacity ?? 12,
  tutors: (co?.tutors || []).map((t) => t.id || t),
  status: co?.status,
});

/** Create or edit a cohort: dates, timetable, seats and who teaches it. */
export function CohortForm({ cohort, programmeId, onSave, saving, onCancel }) {
  const programmes = useQuery({ queryKey: qk.adminProgrammes, queryFn: adminAcademyApi.programmes });
  const tutors = useQuery({ queryKey: qk.adminTutors, queryFn: adminAcademyApi.tutors });
  const form = useForm({ resolver: zodResolver(cohortInput), defaultValues: toForm(cohort, programmeId) });
  const { register, control, handleSubmit, watch, setValue, setError, getValues, formState } = form;
  const errors = formState.errors;
  const schedule = useFieldArray({ control, name: 'schedule' });
  const [rootError, setRootError] = useState(null);

  // Suggest an end date from the programme length, until someone types one.
  const autoEnd = useRef(!cohort);
  const programme = programmes.data?.find((p) => p.id === watch('programme'));
  const start = watch('startDate');
  useEffect(() => {
    if (!autoEnd.current || !programme || !start) return;
    setValue('endDate', addDays(start, programme.durationWeeks * 7 - 1));
  }, [programme?.id, start]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = handleSubmit(async (body) => {
    setRootError(null);
    try {
      await onSave(body);
    } catch (err) {
      if (!applyServerErrors(err, setError)) setRootError(err.message);
    }
  });

  const chosen = watch('tutors') || [];
  const toggleTutor = (id) =>
    setValue(
      'tutors',
      chosen.includes(id) ? chosen.filter((t) => t !== id) : [...chosen, id],
      { shouldDirty: true }
    );

  return (
    <form onSubmit={submit} className={c.form} noValidate>
      {rootError && (
        <p className={c.formError} role="alert">
          {rootError}
        </p>
      )}
      <section className={c.section}>
        <Select
          label="Programme"
          placeholder={programmes.isLoading ? 'Loading…' : 'Choose a programme'}
          disabled={!!cohort}
          options={(programmes.data || []).map((p) => ({ value: p.id, label: `${p.title} (${p.durationWeeks} weeks)` }))}
          error={errors.programme?.message}
          {...register('programme')}
        />
        <Input label="Name" placeholder="March 2027 (Weekends)" required error={errors.name?.message} {...register('name')} />
        <div className={c.row2}>
          <Input label="Starts" type="date" required error={errors.startDate?.message} {...register('startDate')} />
          <Input
            label="Ends"
            type="date"
            required
            hint={autoEnd.current && programme ? `${programme.durationWeeks} weeks from the start` : undefined}
            error={errors.endDate?.message}
            {...register('endDate', { onChange: () => (autoEnd.current = false) })}
          />
        </div>
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Timetable</h3>
        <p className={c.fieldHint}>Kano time. Each class day becomes a session on the attendance sheet and in students’ calendars.</p>
        {errors.schedule?.message && (
          <p className={c.fieldError} role="alert">
            {errors.schedule.message}
          </p>
        )}
        {errors.schedule?.root?.message && (
          <p className={c.fieldError} role="alert">
            {errors.schedule.root.message}
          </p>
        )}
        <ul className={s.repeat}>
          {schedule.fields.map((f, i) => (
            <li key={f.id} className={s.schedRow}>
              <Select label={i === 0 ? 'Day' : undefined} aria-label={`Class ${i + 1} day`} options={DAYS.map((d) => ({ value: d, label: WEEKDAY_LABELS[d] }))} {...register(`schedule.${i}.day`)} />
              <Input label={i === 0 ? 'From' : undefined} aria-label={`Class ${i + 1} starts`} type="time" step={900} error={errors.schedule?.[i]?.start?.message} {...register(`schedule.${i}.start`)} />
              <Input label={i === 0 ? 'To' : undefined} aria-label={`Class ${i + 1} ends`} type="time" step={900} error={errors.schedule?.[i]?.end?.message} {...register(`schedule.${i}.end`)} />
              <IconButton label={`Remove class ${i + 1}`} disabled={schedule.fields.length === 1} onClick={() => schedule.remove(i)}>
                <X size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          size="sm"
          iconLeft={<Plus size={15} />}
          disabled={schedule.fields.length >= 7}
          onClick={() => {
            const last = getValues(`schedule.${schedule.fields.length - 1}`) || { start: '10:00', end: '14:00' };
            schedule.append({ day: 0, start: last.start, end: last.end });
          }}
        >
          Add a class day
        </Button>
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Seats and place</h3>
        <div className={c.row2}>
          <Input label="Seats" type="number" inputMode="numeric" required error={errors.capacity?.message} {...register('capacity')} />
          {cohort && <Select label="Status" options={COHORT_STATUS.values.map((v) => ({ value: v, label: COHORT_STATUS_LABELS[v] }))} {...register('status')} />}
        </div>
        {cohort?.enrolledCount > 0 && <p className={c.fieldHint}>{cohort.enrolledCount} enrolled. Adding seats to a full cohort reopens it and emails the waitlist.</p>}
        <Input label="Where" optional error={errors.location?.message} {...register('location')} />
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Tutors</h3>
        <p className={c.fieldHint}>They see this cohort, take its attendance and grade its work.</p>
        {tutors.data?.length === 0 && <p className={c.fieldHint}>Nobody has the tutor role yet. Give it to someone under Users &amp; roles.</p>}
        <div className={s.chips} role="group" aria-label="Tutors">
          {(tutors.data || []).map((t) => (
            <label key={t.id} className={s.chip}>
              <input type="checkbox" checked={chosen.includes(t.id)} onChange={() => toggleTutor(t.id)} />
              {t.name}
            </label>
          ))}
        </div>
      </section>

      <div className={c.footer}>
        <div className={c.footerRight}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {cohort ? 'Save changes' : 'Open cohort'}
          </Button>
        </div>
      </div>
    </form>
  );
}
