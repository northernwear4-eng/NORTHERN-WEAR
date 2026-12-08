import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ExternalLink, Plus, Search, Shirt, Trash2 } from 'lucide-react';
import { styleInput } from '@northwear/shared/schemas';
import { SEWING_RATES } from '@northwear/shared/pricing';
import { GENDERS, OCCASIONS, OCCASION_LABELS, STYLE_CATEGORIES, STYLE_CATEGORY_LABELS } from '@northwear/shared/constants';
import { adminCatalogueApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { assetUrl } from '@/lib/api';
import { imageUrl } from '@/lib/media';
import { formatNaira, formatDate } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Checkbox, Drawer, EmptyState, Input, Select, Table, Textarea } from '@/components/ui';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import { AdminImageField, ConfirmDelete, useAdminList, useCatalogueMutations } from './shared';
import a from '../admin.module.scss';
import s from './catalogueAdmin.module.scss';

const formSchema = styleInput.omit({ details: true }).extend({ detailsText: z.string().max(3000).optional() });
const GENDER_LABELS = { men: 'Men', women: 'Women', kids: 'Children', unisex: 'Unisex' };

const toForm = (st) => ({
  name: st?.name || '',
  slug: st?.slug || '',
  category: st?.category || 'kaftan',
  gender: st?.gender || 'men',
  occasions: st?.occasions || [],
  basePrice: st?.basePrice ?? '',
  turnaroundDays: st?.turnaroundDays ?? 14,
  sewingPrice: st?.sewingPrice ?? '',
  description: st?.description || '',
  detailsText: (st?.details || []).join('\n'),
  images: st?.images || [],
  optionGroups: st?.optionGroups || [],
  allowedFabrics: (st?.allowedFabrics || []).map(String),
  defaultFabric: st?.defaultFabric ? String(st.defaultFabric) : null,
  tryOnEnabled: st?.tryOnEnabled ?? false,
  featured: st?.featured ?? false,
  published: st?.published ?? true,
});

function OptionGroup({ control, register, index, errors, onRemove }) {
  const { fields, append, remove } = useFieldArray({ control, name: `optionGroups.${index}.options` });
  const e = errors?.optionGroups?.[index];
  return (
    <div className={s.group}>
      <div className={s.groupHead}>
        <strong>Option group {index + 1}</strong>
        <button type="button" className={s.iconDanger} aria-label="Remove group" onClick={onRemove}>
          <Trash2 size={16} />
        </button>
      </div>
      <div className={s.row2}>
        <Input label="Label" placeholder="Neckline" error={e?.label?.message} {...register(`optionGroups.${index}.label`)} />
        <Input label="Key" placeholder="neckline" hint="Lowercase, no spaces" error={e?.key?.message} {...register(`optionGroups.${index}.key`)} />
      </div>
      <div className={s.row2}>
        <Select label="Choice" options={[{ value: 'single', label: 'Pick one' }, { value: 'multi', label: 'Pick any' }]} {...register(`optionGroups.${index}.type`)} />
        <div style={{ alignSelf: 'end' }}>
          <Checkbox label="Required" {...register(`optionGroups.${index}.required`)} />
        </div>
      </div>
      {fields.map((f, j) => (
        <div key={f.id} className={s.optionRow}>
          <Input label={j === 0 ? 'Option' : undefined} aria-label="Option label" placeholder="Round" error={e?.options?.[j]?.label?.message} {...register(`optionGroups.${index}.options.${j}.label`)} />
          <Input label={j === 0 ? 'Key' : undefined} aria-label="Option key" placeholder="round" error={e?.options?.[j]?.key?.message} {...register(`optionGroups.${index}.options.${j}.key`)} />
          <Input label={j === 0 ? 'Extra ₦' : undefined} aria-label="Extra cost" type="number" inputMode="numeric" {...register(`optionGroups.${index}.options.${j}.priceDelta`)} />
          <button type="button" className={s.iconDanger} aria-label="Remove option" onClick={() => remove(j)} disabled={fields.length === 1}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {e?.options?.message && <p className={s.fieldError}>{e.options.message}</p>}
      <Button variant="ghost" size="sm" iconLeft={<Plus size={15} />} onClick={() => append({ key: '', label: '', priceDelta: 0 })}>
        Add option
      </Button>
    </div>
  );
}

function StyleEditor({ style, onDone }) {
  const { data: opts } = useQuery({ queryKey: qk.adminOptions, queryFn: adminCatalogueApi.options, staleTime: 60_000 });
  const { save, remove } = useCatalogueMutations('styles', 'Style', { onSaved: onDone });
  const [confirm, setConfirm] = useState(false);
  const form = useForm({ resolver: zodResolver(formSchema), defaultValues: toForm(style) });
  const { register, control, handleSubmit, watch, setValue, setError, formState } = form;
  const errors = formState.errors;
  const groups = useFieldArray({ control, name: 'optionGroups' });
  const allowed = watch('allowedFabrics');
  const occasions = watch('occasions');
  const images = watch('images');
  // "Sew it for me": what we charge to make this style from Market cloth. Blank uses the category's rate.
  const sewingRate = SEWING_RATES[watch('category')];

  const submit = handleSubmit(({ detailsText, ...values }) => {
    const body = { ...values, details: (detailsText || '').split('\n').map((l) => l.trim()).filter(Boolean) };
    if (body.defaultFabric && !body.allowedFabrics.includes(body.defaultFabric)) body.defaultFabric = body.allowedFabrics[0] || null;
    if (!body.defaultFabric && body.allowedFabrics.length) body.defaultFabric = body.allowedFabrics[0];
    save.mutate({ id: style?._id, body }, { onError: (err) => !applyServerErrors(err, setError) && setError('root', { message: err.message }) });
  });

  const toggleIn = (field, value) => {
    const cur = form.getValues(field);
    setValue(field, cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value], { shouldDirty: true });
  };

  return (
    <form onSubmit={submit} className={s.form} noValidate>
      {errors.root && (
        <p className={s.formError} role="alert">
          {errors.root.message}
        </p>
      )}
      <section className={s.section}>
        <h3 className={s.sectionTitle}>The basics</h3>
        <Input label="Name" required error={errors.name?.message} {...register('name')} />
        <Input label="Web address" optional prefix="/styles/" hint="Leave blank to make one from the name" error={errors.slug?.message} {...register('slug')} />
        <div className={s.row2}>
          <Select label="Category" options={STYLE_CATEGORIES.values.map((c) => ({ value: c, label: STYLE_CATEGORY_LABELS[c] }))} {...register('category')} />
          <Select label="For" options={GENDERS.values.map((g) => ({ value: g, label: GENDER_LABELS[g] || g }))} {...register('gender')} />
        </div>
        <div className={s.row2}>
          <Input label="Starting price" prefix="₦" type="number" inputMode="numeric" required error={errors.basePrice?.message} {...register('basePrice')} />
          <Input label="Turnaround" suffix="days" type="number" inputMode="numeric" error={errors.turnaroundDays?.message} {...register('turnaroundDays')} />
        </div>
        <Input
          label="Sewing charge for Market cloth"
          optional
          prefix="₦"
          type="number"
          inputMode="numeric"
          placeholder={sewingRate ? String(sewingRate.price) : undefined}
          hint={
            sewingRate
              ? `What a customer pays us to sew this style from cloth they buy in the Market. Leave blank for the usual ${formatNaira(sewingRate.price)}.`
              : 'Set a charge to offer this style to customers buying cloth in the Market. Leave blank and it isn’t offered.'
          }
          error={errors.sewingPrice?.message}
          {...register('sewingPrice')}
        />
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={s.fieldLabel} style={{ marginBottom: 8 }}>
            Occasions
          </legend>
          <div className={s.chipSet}>
            {OCCASIONS.map((o) => (
              <label key={o} className={s.pick}>
                <input type="checkbox" checked={occasions.includes(o)} onChange={() => toggleIn('occasions', o)} />
                {OCCASION_LABELS[o]}
              </label>
            ))}
          </div>
        </fieldset>
        <Textarea label="Description" rows={4} error={errors.description?.message} {...register('description')} />
        <Textarea label="Details" rows={4} hint="One per line, e.g. “Hand-finished embroidery at the neck”" {...register('detailsText')} />
      </section>

      <section className={s.section}>
        <h3 className={s.sectionTitle}>Photos</h3>
        <AdminImageField folder="styles" value={images} onChange={(v) => setValue('images', v, { shouldDirty: true })} hint="Portrait (4:5) works best. The first photo is the cover." />
      </section>

      <section className={s.section}>
        <h3 className={s.sectionTitle}>Fabrics</h3>
        <div className={s.fabricPicker}>
          {(opts?.fabrics || []).map((f) => (
            <label key={f._id} className={s.pick}>
              <input type="checkbox" checked={allowed.includes(f._id)} onChange={() => toggleIn('allowedFabrics', f._id)} />
              <FabricSwatch fabric={f} size={18} /> {f.name}
            </label>
          ))}
        </div>
        {allowed.length > 1 && (
          <Select
            label="Default fabric"
            options={allowed.map((id) => ({ value: id, label: opts?.fabrics.find((f) => f._id === id)?.name || id }))}
            {...register('defaultFabric', { setValueAs: (v) => v || null })}
          />
        )}
      </section>

      <section className={s.section}>
        <h3 className={s.sectionTitle}>Options customers choose</h3>
        {groups.fields.map((g, i) => (
          <OptionGroup key={g.id} control={control} register={register} index={i} errors={errors} onRemove={() => groups.remove(i)} />
        ))}
        <Button variant="secondary" size="sm" iconLeft={<Plus size={15} />} onClick={() => groups.append({ key: '', label: '', type: 'single', required: true, options: [{ key: '', label: '', priceDelta: 0 }] })}>
          Add option group
        </Button>
      </section>

      <section className={s.section}>
        <h3 className={s.sectionTitle}>Visibility</h3>
        <div className={s.toggles}>
          <Checkbox label="Published" description="Shown in the shop" {...register('published')} />
          <Checkbox label="Signature piece" description="Featured first in the collections" {...register('featured')} />
          <Checkbox label="Try-on enabled" description="Needs at least one garment image under Try-on assets" {...register('tryOnEnabled')} />
        </div>
      </section>

      <div className={s.footer}>
        {style && (
          <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={() => setConfirm(true)}>
            Delete
          </Button>
        )}
        <div className={s.footerRight}>
          <Button variant="ghost" onClick={() => onDone(null)}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {style ? 'Save changes' : 'Create style'}
          </Button>
        </div>
      </div>
      <ConfirmDelete open={confirm} onClose={() => setConfirm(false)} name={style?.name} loading={remove.isPending} onConfirm={() => remove.mutate(style._id)} />
    </form>
  );
}

export default function StylesPage() {
  const { q, setQ, list, setParam, tableSort } = useAdminList('styles', { defaultSort: '-createdAt' });
  const [editing, setEditing] = useState(null); // style | 'new' | null
  const rows = list.data?.data || [];

  const columns = [
    {
      key: 'name',
      header: 'Style',
      sortable: true,
      cell: (st) => (
        <span className={s.thumbCell}>
          {st.images?.[0] ? <img src={assetUrl(imageUrl(st.images[0].url, { w: 80, h: 100 }))} alt="" /> : <span className={s.noImg} />}
          <span>
            <span className={a.strong}>{st.name}</span>
            <span className={a.mutedSmall}>{STYLE_CATEGORY_LABELS[st.category]}</span>
          </span>
        </span>
      ),
    },
    { key: 'basePrice', header: 'From', sortable: true, align: 'right', cell: (st) => formatNaira(st.basePrice) },
    { key: 'gender', header: 'For', hideable: true, cell: (st) => GENDER_LABELS[st.gender] || st.gender },
    {
      key: 'flags',
      header: 'Status',
      cell: (st) => (
        <span className={a.badges}>
          {st.published ? <Badge tone="success" size="sm">Live</Badge> : <Badge tone="outline" size="sm">Draft</Badge>}
          {st.tryOnEnabled && <Badge tone="gold" size="sm">Try-on</Badge>}
          {st.featured && <Badge tone="accent" size="sm">Signature</Badge>}
        </span>
      ),
    },
    { key: 'updatedAt', header: 'Updated', sortable: true, hideable: true, cell: (st) => formatDate(st.updatedAt) },
  ];

  return (
    <div className={a.page}>
      <Seo title="Styles" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Catalogue</p>
          <h1 className={a.title}>Styles</h1>
          <p className={a.muted}>{list.data ? `${list.data.meta.total} styles` : ' '}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button variant="ghost" to="/collections" iconRight={<ExternalLink size={15} />}>
            View shop
          </Button>
          <Button iconLeft={<Plus size={16} />} onClick={() => setEditing('new')}>
            New style
          </Button>
        </div>
      </header>
      <div className={s.toolbar}>
        <Input aria-label="Search styles" placeholder="Search by name or category" prefix={<Search size={16} />} value={q} onChange={(e) => setQ(e.target.value)} type="search" />
      </div>
      <Table
        caption="Styles"
        columns={columns}
        rows={rows}
        rowKey={(r) => r._id}
        loading={list.isLoading}
        sort={tableSort}
        onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
        onRowClick={setEditing}
        storageKey="admin-styles"
        empty={<EmptyState compact icon={<Shirt />} title="No styles yet" description="Add your first style to start selling." action={<Button onClick={() => setEditing('new')}>New style</Button>} />}
        pagination={list.data && { ...list.data.meta, onPageChange: (p) => setParam('page', String(p)) }}
      />
      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New style' : editing?.name} width={680}>
        {editing && <StyleEditor key={editing._id || 'new'} style={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Drawer>
    </div>
  );
}
