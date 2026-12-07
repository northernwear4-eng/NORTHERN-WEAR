import { useState } from 'react';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2, X } from 'lucide-react';
import { programmeInput } from '@northwear/shared/schemas';
import { PROGRAMME_LEVELS, PROGRAMME_LEVEL_LABELS, PROGRAMME_MODES, PROGRAMME_MODE_LABELS } from '@northwear/shared/constants';
import { applyServerErrors } from '@/lib/forms';
import { formatNaira } from '@/lib/format';
import { Button, Checkbox, IconButton, Input, Select, Textarea } from '@/components/ui';
import { AdminImageField } from '../catalogue/shared';
import { LinesField } from './shared';
import c from '../catalogue/catalogueAdmin.module.scss';
import s from './academyAdmin.module.scss';

export const programmeToForm = (p) => ({
  title: p?.title || '',
  level: p?.level || 'beginner',
  durationWeeks: p?.durationWeeks ?? 8,
  mode: p?.mode || 'in_person',
  fee: p?.fee ?? '',
  instalmentPlan: { allowed: p?.instalmentPlan?.allowed ?? true, parts: p?.instalmentPlan?.parts ?? 2 },
  summary: p?.summary || '',
  description: p?.description || '',
  outcomes: p?.outcomes || [],
  curriculum: (p?.curriculum || []).map(({ week, title, topics }) => ({ week, title, topics: topics || [] })),
  kitIncluded: p?.kitIncluded || [],
  coverImage: p?.coverImage?.url ? { url: p.coverImage.url, alt: p.coverImage.alt || '' } : undefined,
  faqs: (p?.faqs || []).map(({ q, a }) => ({ q, a })),
  certificateRules: {
    minAttendancePct: p?.certificateRules?.minAttendancePct ?? 80,
    mustPassAllPracticals: p?.certificateRules?.mustPassAllPracticals ?? true,
    passMarkPct: p?.certificateRules?.passMarkPct ?? 50,
    finalProject: p?.certificateRules?.finalProject ?? true,
  },
  published: p?.published ?? false,
});

/**
 * Everything a student reads on the programme page, plus the rules the
 * certificate engine applies. Used to create and to edit.
 */
export function ProgrammeForm({ programme, onSave, saving, onCancel, onDelete }) {
  const form = useForm({ resolver: zodResolver(programmeInput), defaultValues: programmeToForm(programme) });
  const { register, control, handleSubmit, watch, setValue, setError, formState } = form;
  const errors = formState.errors;
  const curriculum = useFieldArray({ control, name: 'curriculum' });
  const faqs = useFieldArray({ control, name: 'faqs' });
  const [rootError, setRootError] = useState(null);

  const fee = Number(watch('fee')) || 0;
  const parts = Number(watch('instalmentPlan.parts')) || 1;
  const allowed = watch('instalmentPlan.allowed');

  const submit = handleSubmit(async (body) => {
    setRootError(null);
    try {
      await onSave(body);
      form.reset(body);
    } catch (err) {
      if (!applyServerErrors(err, setError)) setRootError(err.message);
    }
  });

  return (
    <form onSubmit={submit} className={c.form} noValidate>
      {rootError && (
        <p className={c.formError} role="alert">
          {rootError}
        </p>
      )}

      <section className={c.section}>
        <h3 className={c.sectionTitle}>The programme</h3>
        <Input label="Title" required error={errors.title?.message} {...register('title')} />
        <div className={c.row2}>
          <Select label="Level" options={PROGRAMME_LEVELS.values.map((v) => ({ value: v, label: PROGRAMME_LEVEL_LABELS[v] }))} {...register('level')} />
          <Select label="Where it’s taught" options={PROGRAMME_MODES.values.map((v) => ({ value: v, label: PROGRAMME_MODE_LABELS[v] }))} {...register('mode')} />
        </div>
        <Input label="Length" suffix="weeks" type="number" inputMode="numeric" required error={errors.durationWeeks?.message} {...register('durationWeeks')} />
        <Textarea label="Summary" hint="One or two sentences for the programme card." rows={2} required error={errors.summary?.message} {...register('summary')} />
        <Textarea label="Full description" optional rows={5} error={errors.description?.message} {...register('description')} />
        <AdminImageField
          single
          folder="academy"
          label="Cover photo"
          hint="Landscape, at the bench or of finished work. It heads the programme page."
          value={watch('coverImage') ? [watch('coverImage')] : []}
          onChange={(v) => setValue('coverImage', v[0] ? { url: v[0].url, alt: v[0].alt || '' } : undefined, { shouldDirty: true })}
        />
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Fee</h3>
        <Input label="Fee" prefix="₦" type="number" inputMode="numeric" required hint="Enter 0 for a free programme." error={errors.fee?.message} {...register('fee')} />
        <Checkbox label="Allow instalments" description="Students pay the first part to enrol and the rest across the course." {...register('instalmentPlan.allowed')} />
        {allowed && (
          <Input
            label="Number of parts"
            type="number"
            inputMode="numeric"
            hint={fee > 0 && parts > 1 ? `About ${formatNaira(Math.round(fee / parts / 500) * 500)} each` : undefined}
            error={errors.instalmentPlan?.parts?.message}
            {...register('instalmentPlan.parts')}
          />
        )}
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Certificate rules</h3>
        <p className={c.fieldHint}>Checked automatically after every grade, attendance mark and payment. The certificate is issued the moment all of them pass.</p>
        <div className={c.row2}>
          <Input label="Minimum attendance" suffix="%" type="number" inputMode="numeric" error={errors.certificateRules?.minAttendancePct?.message} {...register('certificateRules.minAttendancePct')} />
          <Input label="Pass mark per practical" suffix="%" type="number" inputMode="numeric" error={errors.certificateRules?.passMarkPct?.message} {...register('certificateRules.passMarkPct')} />
        </div>
        <Checkbox label="Every practical must pass" {...register('certificateRules.mustPassAllPracticals')} />
        <Checkbox label="A graded final project is required" {...register('certificateRules.finalProject')} />
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>What they’ll learn</h3>
        <Controller
          control={control}
          name="outcomes"
          render={({ field }) => <LinesField label="Outcomes" hint="One per line." rows={4} value={field.value} onChange={field.onChange} />}
        />
        <Controller
          control={control}
          name="kitIncluded"
          render={({ field }) => <LinesField label="Kit included" hint="One per line, e.g. “Tailor’s shears”." rows={4} value={field.value} onChange={field.onChange} />}
        />
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Curriculum</h3>
        <p className={c.fieldHint}>The week-by-week outline on the public page. Lessons themselves live in the Lessons tab.</p>
        <ul className={s.repeat}>
          {curriculum.fields.map((f, i) => (
            <li key={f.id} className={s.repeatItem}>
              <div className={s.inline}>
                <Input label="Week" type="number" inputMode="numeric" error={errors.curriculum?.[i]?.week?.message} {...register(`curriculum.${i}.week`)} />
                <Input label="Title" error={errors.curriculum?.[i]?.title?.message} {...register(`curriculum.${i}.title`)} />
              </div>
              <Controller
                control={control}
                name={`curriculum.${i}.topics`}
                render={({ field }) => <LinesField label="Topics" hint="One per line." rows={3} value={field.value} onChange={field.onChange} />}
              />
              <IconButton label={`Remove week ${i + 1}`} size="sm" className={s.repeatRemove} onClick={() => curriculum.remove(i)}>
                <X size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          size="sm"
          iconLeft={<Plus size={15} />}
          onClick={() => curriculum.append({ week: (Number(watch(`curriculum.${curriculum.fields.length - 1}.week`)) || 0) + 1, title: '', topics: [] })}
        >
          Add a week
        </Button>
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Questions people ask</h3>
        <ul className={s.repeat}>
          {faqs.fields.map((f, i) => (
            <li key={f.id} className={s.repeatItem}>
              <Input label="Question" error={errors.faqs?.[i]?.q?.message} {...register(`faqs.${i}.q`)} />
              <Textarea label="Answer" rows={2} error={errors.faqs?.[i]?.a?.message} {...register(`faqs.${i}.a`)} />
              <IconButton label={`Remove question ${i + 1}`} size="sm" className={s.repeatRemove} onClick={() => faqs.remove(i)}>
                <X size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
        <Button variant="secondary" size="sm" iconLeft={<Plus size={15} />} onClick={() => faqs.append({ q: '', a: '' })}>
          Add a question
        </Button>
      </section>

      <section className={c.section}>
        <Checkbox label="Published" description="Listed on the Academy page and open for enrolment." {...register('published')} />
      </section>

      <div className={c.footer}>
        {onDelete && (
          <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={onDelete}>
            Delete
          </Button>
        )}
        <div className={c.footerRight}>
          {onCancel && (
            <Button variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" loading={saving} disabled={programme && !formState.isDirty}>
            {programme ? 'Save changes' : 'Create programme'}
          </Button>
        </div>
      </div>
    </form>
  );
}
