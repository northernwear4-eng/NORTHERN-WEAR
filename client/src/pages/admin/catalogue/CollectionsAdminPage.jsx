import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Layers, Plus, Trash2, X } from 'lucide-react';
import { collectionInput } from '@northwear/shared/schemas';
import { adminCatalogueApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Checkbox, Drawer, EmptyState, Input, Select, Table, Textarea } from '@/components/ui';
import { AdminImageField, ConfirmDelete, useAdminList, useCatalogueMutations } from './shared';
import a from '../admin.module.scss';
import s from './catalogueAdmin.module.scss';

const toForm = (c) => ({
  name: c?.name || '',
  slug: c?.slug || '',
  description: c?.description || '',
  coverImage: c?.coverImage || null,
  styles: (c?.styles || []).map(String),
  order: c?.order ?? 0,
  published: c?.published ?? true,
});

function CollectionEditor({ collection, onDone }) {
  const { data: opts } = useQuery({ queryKey: qk.adminOptions, queryFn: adminCatalogueApi.options, staleTime: 60_000 });
  const { save, remove } = useCatalogueMutations('collections', 'Collection', { onSaved: onDone });
  const [confirm, setConfirm] = useState(false);
  const { register, handleSubmit, watch, setValue, setError, formState } = useForm({ resolver: zodResolver(collectionInput), defaultValues: toForm(collection) });
  const errors = formState.errors;
  const chosen = watch('styles');
  const cover = watch('coverImage');
  const styleName = (id) => opts?.styles.find((st) => st._id === id)?.name || 'Unknown style';
  const available = (opts?.styles || []).filter((st) => !chosen.includes(st._id));

  const move = (i, d) => {
    const next = [...chosen];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setValue('styles', next, { shouldDirty: true });
  };

  return (
    <form onSubmit={handleSubmit((body) => save.mutate({ id: collection?._id, body }, { onError: (err) => !applyServerErrors(err, setError) && setError('root', { message: err.message }) }))} className={s.form} noValidate>
      {errors.root && <p className={s.formError}>{errors.root.message}</p>}
      <section className={s.section}>
        <Input label="Name" required error={errors.name?.message} {...register('name')} />
        <Input label="Web address" optional prefix="/collections/" error={errors.slug?.message} {...register('slug')} />
        <Textarea label="Description" rows={3} {...register('description')} />
        <AdminImageField single folder="collections" label="Cover photo" hint="Wide (16:9) works best." value={cover ? [cover] : []} onChange={(v) => setValue('coverImage', v[0] || null, { shouldDirty: true })} />
      </section>
      <section className={s.section}>
        <h3 className={s.sectionTitle}>Styles in this collection</h3>
        {chosen.length === 0 && <p className={a.muted}>No styles yet. Add some below.</p>}
        <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }}>
          {chosen.map((id, i) => (
            <li key={id}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ flex: 1 }}>{styleName(id)}</span>
                <button type="button" className={s.iconDanger} aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp size={15} />
                </button>
                <button type="button" className={s.iconDanger} aria-label="Move down" disabled={i === chosen.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown size={15} />
                </button>
                <button type="button" className={s.iconDanger} aria-label={`Remove ${styleName(id)}`} onClick={() => setValue('styles', chosen.filter((x) => x !== id), { shouldDirty: true })}>
                  <X size={15} />
                </button>
              </span>
            </li>
          ))}
        </ol>
        {available.length > 0 && (
          <Select
            aria-label="Add a style"
            placeholder="Add a style…"
            value=""
            options={available.map((st) => ({ value: st._id, label: st.name }))}
            onChange={(e) => e.target.value && setValue('styles', [...chosen, e.target.value], { shouldDirty: true })}
          />
        )}
      </section>
      <section className={s.section}>
        <div className={s.row2}>
          <Input label="Order" type="number" hint="Lower numbers show first" {...register('order')} />
          <div style={{ alignSelf: 'center' }}>
            <Checkbox label="Published" {...register('published')} />
          </div>
        </div>
      </section>
      <div className={s.footer}>
        {collection && (
          <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={() => setConfirm(true)}>
            Delete
          </Button>
        )}
        <div className={s.footerRight}>
          <Button variant="ghost" onClick={() => onDone(null)}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {collection ? 'Save changes' : 'Create collection'}
          </Button>
        </div>
      </div>
      <ConfirmDelete open={confirm} onClose={() => setConfirm(false)} name={collection?.name} consequence="The styles stay in the shop; only the grouping goes." loading={remove.isPending} onConfirm={() => remove.mutate(collection._id)} />
    </form>
  );
}

export default function CollectionsAdminPage() {
  const { list, setParam } = useAdminList('collections', { defaultSort: 'order' });
  const [editing, setEditing] = useState(null);
  const columns = [
    { key: 'name', header: 'Collection', cell: (c) => <span className={a.strong}>{c.name}</span> },
    { key: 'styles', header: 'Styles', align: 'right', cell: (c) => c.styles.length },
    { key: 'order', header: 'Order', align: 'right', cell: (c) => c.order },
    { key: 'published', header: 'Status', cell: (c) => (c.published ? <Badge tone="success" size="sm">Live</Badge> : <Badge tone="outline" size="sm">Hidden</Badge>) },
  ];
  return (
    <div className={a.page}>
      <Seo title="Collections" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Catalogue</p>
          <h1 className={a.title}>Collections</h1>
          <p className={a.muted}>Groupings shown as tabs across the shop.</p>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setEditing('new')}>
          New collection
        </Button>
      </header>
      <Table
        caption="Collections"
        columns={columns}
        rows={list.data?.data || []}
        rowKey={(r) => r._id}
        loading={list.isLoading}
        onRowClick={setEditing}
        empty={<EmptyState compact icon={<Layers />} title="No collections yet" />}
        pagination={list.data && { ...list.data.meta, onPageChange: (p) => setParam('page', String(p)) }}
      />
      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New collection' : editing?.name} width={560}>
        {editing && <CollectionEditor key={editing._id || 'new'} collection={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Drawer>
    </div>
  );
}
