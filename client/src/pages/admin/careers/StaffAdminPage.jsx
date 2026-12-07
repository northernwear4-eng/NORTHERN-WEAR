import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { CalendarDays, Clock, Pencil, Plus, Trash2, Users2 } from 'lucide-react';
import { staffUpdateInput } from '@northwear/shared/schemas';
import { adminCareersApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { formatSchedule } from '@/lib/academy';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Avatar, Badge, Button, Checkbox, Drawer, EmptyState, IconButton, Input, Select, Skeleton, Textarea } from '@/components/ui';
import { LinesField } from '../academy/shared';
import { useCareersRefresh } from './shared';
import a from '../admin.module.scss';
import c from '../catalogue/catalogueAdmin.module.scss';
import s from './careersAdmin.module.scss';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const hoursSummary = (availability = []) => (availability.length ? formatSchedule(availability) : 'No hours set');

export default function StaffAdminPage() {
  const [params, setParams] = useSearchParams();
  const editId = params.get('edit');
  const refresh = useCareersRefresh();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminTeam, queryFn: adminCareersApi.staff });
  const editing = data?.find((m) => m.id === editId);
  const close = () => setParams({}, { replace: true });

  const save = async (body) => {
    await adminCareersApi.updateStaff(editing.id, body);
    toast.success('Saved', { description: body.active ? 'New hours apply to bookings straight away.' : `${editing.name} won’t be offered for bookings.` });
    refresh();
    close();
  };

  const active = data?.filter((m) => m.active) || [];
  const inactive = data?.filter((m) => !m.active) || [];

  return (
    <div className={a.page}>
      <Seo title="Staff" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>People</p>
          <h1 className={a.title}>Staff</h1>
          <p className={a.muted}>Who works here, what they do, and the hours customers and applicants can book with them.</p>
        </div>
        <Button to="/admin/applicants" variant="secondary">
          Hiring? See applicants
        </Button>
      </header>

      {isLoading && (
        <div className={s.staffGrid}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={200} radius={12} />
          ))}
        </div>
      )}
      {isError && <EmptyState title="We couldn’t load the team" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.length && <EmptyState icon={<Users2 />} title="No staff yet" description="Hire someone from the applicant pipeline and they appear here, ready for the rota." action={<Button to="/admin/applicants">Applicants</Button>} />}
      {active.length > 0 && (
        <ul className={s.staffGrid}>
          {active.map((m) => (
            <StaffCard key={m.id} m={m} onEdit={() => setParams({ edit: m.id }, { replace: true })} />
          ))}
        </ul>
      )}
      {inactive.length > 0 && (
        <>
          <h2 className={s.groupHead}>No longer taking bookings ({inactive.length})</h2>
          <ul className={s.staffGrid}>
            {inactive.map((m) => (
              <StaffCard key={m.id} m={m} onEdit={() => setParams({ edit: m.id }, { replace: true })} />
            ))}
          </ul>
        </>
      )}

      <Drawer open={!!editing} onClose={close} title={editing ? `Edit ${editing.name}` : 'Edit'} width={560}>
        {editing && <StaffForm key={editing.id} member={editing} onSave={save} onCancel={close} />}
      </Drawer>
    </div>
  );
}

function StaffCard({ m, onEdit }) {
  return (
    <li className={s.staffCard} data-inactive={!m.active || undefined}>
      <div className={s.staffTop}>
        <Avatar src={m.avatarUrl} name={m.name} size={48} />
        <div className={s.staffWho}>
          <h3>{m.name}</h3>
          <p className={a.muted}>{m.title}</p>
        </div>
        <IconButton label={`Edit ${m.name}`} onClick={onEdit}>
          <Pencil size={16} />
        </IconButton>
      </div>
      {m.skills.length > 0 && (
        <ul className={s.skillChips}>
          {m.skills.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      )}
      <p className={s.staffLine}>
        <Clock size={14} aria-hidden="true" /> {hoursSummary(m.availability)}
      </p>
      <p className={s.staffLine}>
        <CalendarDays size={14} aria-hidden="true" />
        {m.upcoming ? <PrefetchLink to="/admin/appointments">{m.upcoming} upcoming appointments</PrefetchLink> : 'Nothing booked'}
      </p>
      {!m.active && <Badge tone="outline" size="sm">Not taking bookings</Badge>}
    </li>
  );
}

function StaffForm({ member, onSave, onCancel }) {
  const form = useForm({
    resolver: zodResolver(staffUpdateInput),
    defaultValues: { title: member.title || '', skills: member.skills, bio: member.bio || '', active: member.active, availability: member.availability.map((x) => ({ ...x, day: String(x.day) })) },
  });
  const { register, control, handleSubmit, setError, formState } = form;
  const errors = formState.errors;
  const hours = useFieldArray({ control, name: 'availability' });
  const [rootError, setRootError] = useState(null);

  const submit = handleSubmit(async (body) => {
    setRootError(null);
    try {
      await onSave(body);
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
        <p className={a.muted}>
          {member.email}
          {member.phone ? ` · ${member.phone}` : ''}
        </p>
        <Input label="Job title" required error={errors.title?.message} {...register('title')} />
        <Controller control={control} name="skills" render={({ field }) => <LinesField label="Skills" hint="One per line." rows={3} value={field.value} onChange={field.onChange} />} />
        <Textarea label="Short bio" optional rows={3} maxLength={600} error={errors.bio?.message} {...register('bio')} />
        <Checkbox label="Taking bookings" description="Untick when someone leaves or is away for a while. Their history stays." {...register('active')} />
      </section>
      <section className={c.section}>
        <h3 className={c.sectionTitle}>Hours</h3>
        <p className={c.fieldHint}>When fittings, consultations, interviews and practical tests can be booked with them, inside the workshop’s opening hours.</p>
        <ul className={s.hoursList}>
          {hours.fields.map((f, i) => (
            <li key={f.id}>
              <Select label="Day" options={DAYS.map((d, n) => ({ value: String(n), label: d }))} {...register(`availability.${i}.day`)} />
              <Input label="From" type="time" error={errors.availability?.[i]?.start?.message} {...register(`availability.${i}.start`)} />
              <Input label="To" type="time" error={errors.availability?.[i]?.end?.message} {...register(`availability.${i}.end`)} />
              <IconButton label={`Remove ${DAYS[Number(form.getValues(`availability.${i}.day`))] || 'these'} hours`} onClick={() => hours.remove(i)}>
                <Trash2 size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
        {hours.fields.length < 14 && (
          <Button
            variant="secondary"
            size="sm"
            iconLeft={<Plus size={14} />}
            onClick={() => {
              const last = form.getValues('availability').at(-1);
              hours.append({ day: String(last ? (Number(last.day) + 1) % 7 : 1), start: last?.start || '09:00', end: last?.end || '17:00' });
            }}
          >
            Add a day
          </Button>
        )}
      </section>
      <div className={c.footer}>
        <div className={c.footerRight}>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" loading={formState.isSubmitting} disabled={!formState.isDirty}>
            Save
          </Button>
        </div>
      </div>
    </form>
  );
}
