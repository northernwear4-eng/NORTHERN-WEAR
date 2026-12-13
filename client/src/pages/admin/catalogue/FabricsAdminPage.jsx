import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Palette, Plus, Search, Trash2 } from 'lucide-react';
import { fabricInput } from '@northwear/shared/schemas';
import { FABRIC_PATTERNS } from '@northwear/shared/constants';
import { applyServerErrors } from '@/lib/forms';
import { formatNaira } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Checkbox, Drawer, EmptyState, Input, Select, Table, Textarea } from '@/components/ui';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import { AdminImageField, ConfirmDelete, useAdminList, useCatalogueMutations } from './shared';
import a from '../admin.module.scss';
import s from './catalogueAdmin.module.scss';

const toForm = (f) => ({
  name: f?.name || '',
  slug: f?.slug || '',
  material: f?.material || '',
  colourFamily: f?.colourFamily || '',
  hex: f?.hex || '#B8955A',
  pattern: f?.pattern || 'plain',
  origin: f?.origin || '',
  description: f?.description || '',
  pricePerYard: f?.pricePerYard ?? '',
  stock: f?.stock ?? 0,
  lowStockAt: f?.lowStockAt ?? 10,
  images: f?.images || [],
  swatch: f?.swatch?.url ? { url: f.swatch.url, publicId: f.swatch.publicId, alt: f.swatch.alt || '' } : null,
  published: f?.published ?? true,
});

function FabricEditor({ fabric, onDone }) {
  const { save, remove } = useCatalogueMutations('fabrics', 'Fabric', { onSaved: onDone });
  const [confirm, setConfirm] = useState(false);
  const { register, handleSubmit, watch, setValue, setError, formState } = useForm({ resolver: zodResolver(fabricInput), defaultValues: toForm(fabric) });
  const errors = formState.errors;
  const swatch = watch('swatch');
  const preview = { hex: watch('hex'), pattern: watch('pattern'), swatch, images: watch('images') };

  const submit = handleSubmit((body) =>
    save.mutate({ id: fabric?._id, body }, { onError: (err) => !applyServerErrors(err, setError) && setError('root', { message: err.message }) })
  );

  return (
    <form onSubmit={submit} className={s.form} noValidate>
      {errors.root && <p className={s.formError}>{errors.root.message}</p>}
      <section className={s.section}>
        {/* The picture customers see on every swatch, the fabric page and the design sketch. */}
        <div className={s.swatchPick}>
          <FabricSwatch fabric={preview} size={72} />
          <AdminImageField
            single
            folder="fabrics"
            label="Fabric picture"
            hint={
              swatch
                ? 'Customers see this on every swatch and in the design sketch.'
                : 'Upload a flat close-up of the cloth in daylight, filling the frame. Until you do, we draw it from the colour and pattern below.'
            }
            value={swatch ? [swatch] : []}
            onChange={(v) => setValue('swatch', v[0] || null, { shouldDirty: true })}
          />
        </div>
        <Input label="Name" required error={errors.name?.message} {...register('name')} />
        <Input label="Web address" optional prefix="/fabrics/" error={errors.slug?.message} {...register('slug')} />
        <div className={s.row2}>
          <Input label="Material" placeholder="voile, shadda, lace…" required error={errors.material?.message} {...register('material')} />
          <Input label="Colour family" placeholder="white, navy…" error={errors.colourFamily?.message} {...register('colourFamily')} />
        </div>
        <div className={s.row2}>
          <Input label="Colour" type="color" hint="Used for filters and thread colours" error={errors.hex?.message} {...register('hex')} />
          <Select label="Pattern" options={FABRIC_PATTERNS.map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))} {...register('pattern')} />
        </div>
        <Input label="Origin" optional placeholder="Switzerland, Kano…" {...register('origin')} />
        <Textarea label="Description" rows={3} {...register('description')} />
      </section>
      <section className={s.section}>
        <h3 className={s.sectionTitle}>Price and stock</h3>
        <div className={s.row2}>
          <Input label="Price per yard" prefix="₦" type="number" inputMode="numeric" required error={errors.pricePerYard?.message} {...register('pricePerYard')} />
          <Input label="Yards in stock" type="number" inputMode="numeric" error={errors.stock?.message} {...register('stock')} />
        </div>
        <Input label="Warn me below" suffix="yards" type="number" inputMode="numeric" {...register('lowStockAt')} />
      </section>
      <section className={s.section}>
        <AdminImageField folder="fabrics" value={watch('images')} onChange={(v) => setValue('images', v, { shouldDirty: true })} label="More photos" hint="Shown on the fabric’s page: draped, in the light, made up into a garment." />
        <Checkbox label="Published" description="Shown in the fabric library and on styles" {...register('published')} />
      </section>
      <div className={s.footer}>
        {fabric && (
          <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={() => setConfirm(true)}>
            Delete
          </Button>
        )}
        <div className={s.footerRight}>
          <Button variant="ghost" onClick={() => onDone(null)}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {fabric ? 'Save changes' : 'Add fabric'}
          </Button>
        </div>
      </div>
      <ConfirmDelete open={confirm} onClose={() => setConfirm(false)} name={fabric?.name} loading={remove.isPending} onConfirm={() => remove.mutate(fabric._id)} />
    </form>
  );
}

export default function FabricsAdminPage() {
  const { q, setQ, list, setParam, tableSort } = useAdminList('fabrics');
  const [editing, setEditing] = useState(null);
  const columns = [
    {
      key: 'name',
      header: 'Fabric',
      sortable: true,
      cell: (f) => (
        <span className={s.thumbCell}>
          <FabricSwatch fabric={f} size={36} />
          <span>
            <span className={a.strong}>{f.name}</span>
            <span className={a.mutedSmall}>{f.material}</span>
          </span>
        </span>
      ),
    },
    { key: 'pricePerYard', header: 'Per yard', sortable: true, align: 'right', cell: (f) => formatNaira(f.pricePerYard) },
    {
      key: 'stock',
      header: 'Stock',
      sortable: true,
      align: 'right',
      cell: (f) => (f.stock <= 0 ? <Badge tone="outline" size="sm">Out</Badge> : f.stock <= f.lowStockAt ? <Badge tone="gold" size="sm">{f.stock} yd · low</Badge> : `${f.stock} yd`),
    },
    { key: 'published', header: 'Status', cell: (f) => (f.published ? <Badge tone="success" size="sm">Live</Badge> : <Badge tone="outline" size="sm">Hidden</Badge>) },
  ];
  return (
    <div className={a.page}>
      <Seo title="Fabrics" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Catalogue</p>
          <h1 className={a.title}>Fabrics</h1>
          <p className={a.muted}>{list.data ? `${list.data.meta.total} fabrics` : ' '}</p>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setEditing('new')}>
          Add fabric
        </Button>
      </header>
      <div className={s.toolbar}>
        <Input aria-label="Search fabrics" placeholder="Search by name, material or colour" prefix={<Search size={16} />} value={q} onChange={(e) => setQ(e.target.value)} type="search" />
      </div>
      <Table
        caption="Fabrics"
        columns={columns}
        rows={list.data?.data || []}
        rowKey={(r) => r._id}
        loading={list.isLoading}
        sort={tableSort}
        onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
        onRowClick={setEditing}
        empty={<EmptyState compact icon={<Palette />} title="No fabrics found" />}
        pagination={list.data && { ...list.data.meta, onPageChange: (p) => setParam('page', String(p)) }}
      />
      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New fabric' : editing?.name} width={560}>
        {editing && <FabricEditor key={editing._id || 'new'} fabric={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Drawer>
    </div>
  );
}
