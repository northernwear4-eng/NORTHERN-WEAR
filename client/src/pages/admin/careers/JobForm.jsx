import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { jobInput } from '@northwear/shared/schemas';
import { JOB_TYPES, JOB_TYPE_LABELS } from '@northwear/shared/constants';
import { applyServerErrors } from '@/lib/forms';
import { Button, Checkbox, Input, Select, Textarea } from '@/components/ui';
import { LinesField } from '../academy/shared';
import c from '../catalogue/catalogueAdmin.module.scss';

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export const jobToForm = (j) => ({
  title: j?.title || '',
  department: j?.department || '',
  type: j?.type || 'full_time',
  location: j?.location || 'Kano',
  summary: j?.summary || '',
  description: j?.description || '',
  responsibilities: j?.responsibilities || [],
  requirements: j?.requirements || [],
  skills: j?.skills || [],
  salaryRange: j?.salaryRange || '',
  open: j?.published ?? true,
  closesAt: day(j?.closesAt),
});

/** Everything an applicant reads on the role page. Used to create and to edit. */
export function JobForm({ job, onSave, saving, onCancel, onDelete }) {
  const form = useForm({ resolver: zodResolver(jobInput), defaultValues: jobToForm(job) });
  const { register, control, handleSubmit, setError, formState } = form;
  const errors = formState.errors;
  const [rootError, setRootError] = useState(null);

  const submit = handleSubmit(async (body) => {
    setRootError(null);
    try {
      await onSave({ ...body, closesAt: body.closesAt || null });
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
        <h3 className={c.sectionTitle}>The role</h3>
        <Input label="Title" required error={errors.title?.message} placeholder="e.g. Master Tailor, Babban Riga" {...register('title')} />
        <div className={c.row2}>
          <Input label="Team" required error={errors.department?.message} placeholder="Workshop, Embroidery, Front of House…" {...register('department')} />
          <Select label="Type" options={JOB_TYPES.values.map((v) => ({ value: v, label: JOB_TYPE_LABELS[v] }))} {...register('type')} />
        </div>
        <div className={c.row2}>
          <Input label="Location" required error={errors.location?.message} {...register('location')} />
          <Input label="Pay" optional hint="Shown on the listing. A range or “Per piece”." error={errors.salaryRange?.message} {...register('salaryRange')} />
        </div>
        <Textarea label="Summary" hint="One or two sentences for the listing." rows={2} required error={errors.summary?.message} {...register('summary')} />
        <Textarea label="About the role" optional rows={5} error={errors.description?.message} {...register('description')} />
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Details</h3>
        <Controller control={control} name="responsibilities" render={({ field }) => <LinesField label="Day to day" hint="One per line." rows={4} value={field.value} onChange={field.onChange} error={errors.responsibilities?.message} />} />
        <Controller control={control} name="requirements" render={({ field }) => <LinesField label="What we’re looking for" hint="One per line." rows={4} value={field.value} onChange={field.onChange} error={errors.requirements?.message} />} />
        <Controller
          control={control}
          name="skills"
          render={({ field }) => <LinesField label="Skills" hint="One per line. Applicants tick these on the form." rows={3} value={field.value} onChange={field.onChange} error={errors.skills?.message} />}
        />
      </section>

      <section className={c.section}>
        <h3 className={c.sectionTitle}>Listing</h3>
        <Checkbox label="Open for applications" description="Listed on the careers page. Untick to close it; applications already in stay in the pipeline." {...register('open')} />
        <Input label="Closing date" type="date" optional hint="It comes off the careers page at the end of this day." error={errors.closesAt?.message} {...register('closesAt')} />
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
          <Button type="submit" loading={saving} disabled={job && !formState.isDirty}>
            {job ? 'Save changes' : 'Publish role'}
          </Button>
        </div>
      </div>
    </form>
  );
}
