/** Lesson and assignment editors, opened in a drawer from the programme page. */
import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2, X } from 'lucide-react';
import { assignmentInput, lessonInput } from '@northwear/shared/schemas';
import { LESSON_TYPES, LESSON_TYPE_LABELS } from '@northwear/shared/constants';
import { applyServerErrors } from '@/lib/forms';
import { Button, Checkbox, IconButton, Input, Select, Textarea } from '@/components/ui';
import c from '../catalogue/catalogueAdmin.module.scss';
import s from './academyAdmin.module.scss';

/** Shared submit plumbing: server field errors land on the right input. */
function useSubmit(form, onSave) {
  const [rootError, setRootError] = useState(null);
  const submit = form.handleSubmit(async (body) => {
    setRootError(null);
    try {
      await onSave(body);
    } catch (err) {
      if (!applyServerErrors(err, form.setError)) setRootError(err.message);
    }
  });
  return { submit, rootError };
}

function Footer({ isNew, noun, saving, onCancel, onDelete }) {
  return (
    <div className={c.footer}>
      {!isNew && onDelete && (
        <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={onDelete}>
          Delete
        </Button>
      )}
      <div className={c.footerRight}>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {isNew ? `Add ${noun}` : 'Save changes'}
        </Button>
      </div>
    </div>
  );
}

export function LessonForm({ lesson, defaults, onSave, saving, onCancel, onDelete }) {
  const form = useForm({
    resolver: zodResolver(lessonInput),
    defaultValues: {
      week: lesson?.week ?? defaults?.week ?? 1,
      order: lesson?.order ?? defaults?.order ?? 0,
      title: lesson?.title || '',
      type: lesson?.type || 'video',
      durationMin: lesson?.durationMin ?? '',
      content: lesson?.content || '',
      videoUrl: lesson?.videoUrl || '',
      attachments: lesson?.attachments || [],
    },
  });
  const { register, control, watch, formState } = form;
  const errors = formState.errors;
  const attachments = useFieldArray({ control, name: 'attachments' });
  const { submit, rootError } = useSubmit(form, onSave);
  const type = watch('type');

  return (
    <form onSubmit={submit} className={c.form} noValidate>
      {rootError && (
        <p className={c.formError} role="alert">
          {rootError}
        </p>
      )}
      <section className={c.section}>
        <Input label="Title" required error={errors.title?.message} {...register('title')} />
        <div className={c.row2}>
          <Select label="Type" options={LESSON_TYPES.values.map((v) => ({ value: v, label: LESSON_TYPE_LABELS[v] }))} {...register('type')} />
          <Input label="Length" optional suffix="min" type="number" inputMode="numeric" error={errors.durationMin?.message} {...register('durationMin', { setValueAs: (v) => (v === '' ? undefined : v) })} />
        </div>
        <div className={c.row2}>
          <Input label="Week" type="number" inputMode="numeric" error={errors.week?.message} {...register('week')} />
          <Input label="Order in the week" type="number" inputMode="numeric" hint="Lower comes first." error={errors.order?.message} {...register('order')} />
        </div>
        {type === 'video' && <Input label="Video link" hint="A direct MP4 or streaming link. Students resume where they stopped." error={errors.videoUrl?.message} {...register('videoUrl')} />}
        {type === 'pattern' && <p className={c.fieldHint}>Pattern lessons get a printable A4 sheet with a 1 cm grid and a 5 cm test square, generated for each student.</p>}
        <Textarea
          label={type === 'live' ? 'What to bring and prepare' : 'Notes'}
          hint="Leave a blank line between paragraphs. Start a line with “- ” for a bullet."
          rows={10}
          error={errors.content?.message}
          {...register('content')}
        />
      </section>
      <section className={c.section}>
        <h3 className={c.sectionTitle}>Downloads</h3>
        <ul className={s.repeat}>
          {attachments.fields.map((f, i) => (
            <li key={f.id} className={s.repeatItem}>
              <Input label="Name" error={errors.attachments?.[i]?.name?.message} {...register(`attachments.${i}.name`)} />
              <Input label="Link" type="url" error={errors.attachments?.[i]?.url?.message} {...register(`attachments.${i}.url`)} />
              <IconButton label={`Remove download ${i + 1}`} size="sm" className={s.repeatRemove} onClick={() => attachments.remove(i)}>
                <X size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
        <Button variant="secondary" size="sm" iconLeft={<Plus size={15} />} onClick={() => attachments.append({ name: '', url: '' })}>
          Add a download
        </Button>
      </section>
      <Footer isNew={!lesson} noun="lesson" saving={saving} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}

export function AssignmentForm({ assignment, defaults, onSave, saving, onCancel, onDelete }) {
  const form = useForm({
    resolver: zodResolver(assignmentInput),
    defaultValues: {
      week: assignment?.week ?? defaults?.week ?? 1,
      title: assignment?.title || '',
      brief: assignment?.brief || '',
      rubric: assignment?.rubric?.length ? assignment.rubric : [{ criterion: 'Accuracy of measurements', maxScore: 10 }],
      dueOffsetDays: assignment?.dueOffsetDays ?? 6,
      isPractical: assignment?.isPractical ?? true,
      isFinalProject: assignment?.isFinalProject ?? false,
    },
  });
  const { register, control, watch, formState } = form;
  const errors = formState.errors;
  const rubric = useFieldArray({ control, name: 'rubric' });
  const { submit, rootError } = useSubmit(form, onSave);
  const total = (watch('rubric') || []).reduce((t, r) => t + (Number(r.maxScore) || 0), 0);

  return (
    <form onSubmit={submit} className={c.form} noValidate>
      {rootError && (
        <p className={c.formError} role="alert">
          {rootError}
        </p>
      )}
      <section className={c.section}>
        <Input label="Title" required error={errors.title?.message} {...register('title')} />
        <Textarea label="Brief" hint="What to make, and what to photograph when they hand it in." rows={6} required error={errors.brief?.message} {...register('brief')} />
        <div className={c.row2}>
          <Input label="Week" type="number" inputMode="numeric" error={errors.week?.message} {...register('week')} />
          <Input label="Due" suffix="days after the week starts" type="number" inputMode="numeric" error={errors.dueOffsetDays?.message} {...register('dueOffsetDays')} />
        </div>
        <Checkbox label="Practical" description="Counts towards “every practical must pass”." {...register('isPractical')} />
        <Checkbox label="Final project" description="The piece the certificate waits for." {...register('isFinalProject')} />
      </section>
      <section className={c.section}>
        <h3 className={c.sectionTitle}>Marking</h3>
        <p className={c.fieldHint}>Tutors score each line. Students see the scores and feedback once it’s graded.</p>
        {errors.rubric?.message && (
          <p className={c.fieldError} role="alert">
            {errors.rubric.message}
          </p>
        )}
        <ul className={s.repeat}>
          {rubric.fields.map((f, i) => (
            <li key={f.id} className={s.rubricRow}>
              <Input label={i === 0 ? 'Criterion' : undefined} aria-label={`Criterion ${i + 1}`} error={errors.rubric?.[i]?.criterion?.message} {...register(`rubric.${i}.criterion`)} />
              <Input label={i === 0 ? 'Out of' : undefined} aria-label={`Out of, criterion ${i + 1}`} type="number" inputMode="numeric" error={errors.rubric?.[i]?.maxScore?.message} {...register(`rubric.${i}.maxScore`)} />
              <IconButton label={`Remove criterion ${i + 1}`} disabled={rubric.fields.length === 1} onClick={() => rubric.remove(i)}>
                <X size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <Button variant="secondary" size="sm" iconLeft={<Plus size={15} />} onClick={() => rubric.append({ criterion: '', maxScore: 10 })}>
            Add a criterion
          </Button>
          <p className={s.rubricTotal}>
            Total <strong>{total}</strong> marks
          </p>
        </div>
      </section>
      <Footer isNew={!assignment} noun="assignment" saving={saving} onCancel={onCancel} onDelete={onDelete} />
    </form>
  );
}
