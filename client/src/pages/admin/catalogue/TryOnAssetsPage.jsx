import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, Check, CircleDashed, Plus, Sparkles, Star, Trash2, X } from 'lucide-react';
import { tryOnAssetInput } from '@northwear/shared/schemas';
import { adminCatalogueApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { assetUrl } from '@/lib/api';
import { imageUrl } from '@/lib/media';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, Card, CardHeader, Checkbox, Drawer, EmptyState, RadioCards, Select, Skeleton, Textarea } from '@/components/ui';
import { AdminImageField, ConfirmDelete } from './shared';
import a from '../admin.module.scss';
import s from './catalogueAdmin.module.scss';

const CATEGORIES = [
  { value: 'upper', label: 'Top', description: 'Shirts, jackets, senator tops' },
  { value: 'lower', label: 'Bottom', description: 'Trousers, skirts' },
  { value: 'full', label: 'Full length', description: 'Kaftans, agbada, gowns, abayas' },
];

const GUIDE = [
  'One garment, front-facing, nothing else in the frame',
  'Flat lay or on a hanger against a plain, light wall',
  'Whole garment visible: no cropped sleeves or hems',
  'Even daylight, no strong shadows or flash glare',
  'No model wearing it, no logos or watermarks',
];

/** Checks we can measure automatically once the photo is uploaded. */
function useImageChecks(url) {
  const { data } = useQuery({
    queryKey: ['img-dims', url],
    enabled: !!url,
    staleTime: Infinity,
    queryFn: () =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => resolve(null);
        img.src = assetUrl(url);
      }),
  });
  if (!url || !data) return null;
  return [
    { ok: data.h >= 768, label: `At least 768 px tall (${data.h} px)` },
    { ok: data.h >= data.w * 0.9, label: 'Portrait or square' },
  ];
}

function AssetEditor({ asset, styleId, opts, onDone }) {
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const { register, handleSubmit, watch, setValue, setError, formState } = useForm({
    resolver: zodResolver(tryOnAssetInput),
    defaultValues: {
      style: asset ? String(asset.style?._id || asset.style) : styleId || '',
      fabric: asset?.fabric ? String(asset.fabric._id || asset.fabric) : null,
      garmentImageUrl: asset?.garmentImageUrl || '',
      garmentPublicId: asset?.garmentPublicId,
      category: asset?.category || 'full',
      isDefault: asset?.isDefault ?? !asset,
      notes: asset?.notes || '',
    },
  });
  const errors = formState.errors;
  const url = watch('garmentImageUrl');
  const checks = useImageChecks(url);
  const refresh = () => queryClient.invalidateQueries({ queryKey: qk.adminAssets });

  const save = useMutation({
    mutationFn: (body) => (asset ? adminCatalogueApi.updateAsset(asset._id, body) : adminCatalogueApi.createAsset(body)),
    onSuccess: () => {
      refresh();
      queryClient.invalidateQueries({ queryKey: ['public'] });
      toast.success(asset ? 'Garment image saved.' : 'Garment image added. Customers can try it on now.');
      onDone();
    },
    onError: (err) => !applyServerErrors(err, setError) && setError('root', { message: err.message }),
  });
  const remove = useMutation({
    mutationFn: () => adminCatalogueApi.removeAsset(asset._id),
    onSuccess: () => {
      refresh();
      toast.success('Garment image deleted.');
      onDone();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <form onSubmit={handleSubmit((body) => save.mutate(body))} className={s.form} noValidate>
      {errors.root && <p className={s.formError}>{errors.root.message}</p>}
      <section className={s.section}>
        <Select label="Style" placeholder="Choose a style" error={errors.style?.message} options={(opts?.styles || []).map((st) => ({ value: st._id, label: st.name }))} {...register('style')} />
        <Select
          label="Fabric"
          hint="Leave as “Any fabric” for the default image. Add more images for fabrics that look very different."
          error={errors.fabric?.message}
          options={[{ value: '', label: 'Any fabric (default)' }, ...(opts?.fabrics || []).map((f) => ({ value: f._id, label: f.name }))]}
          {...register('fabric', { setValueAs: (v) => v || null })}
        />
        <RadioCards name="category" legend="What part of the body?" options={CATEGORIES} value={watch('category')} onChange={(v) => setValue('category', v)} columns={3} size="sm" />
      </section>
      <section className={s.section}>
        <AdminImageField
          single
          folder="tryon-assets"
          label="Garment photo"
          value={url ? [{ url, publicId: watch('garmentPublicId') }] : []}
          onChange={(v) => {
            setValue('garmentImageUrl', v[0]?.url || '', { shouldValidate: true });
            setValue('garmentPublicId', v[0]?.publicId);
          }}
        />
        {errors.garmentImageUrl && <p className={s.fieldError}>{errors.garmentImageUrl.message}</p>}
        {checks && (
          <ul className={s.checklist} aria-label="Automatic checks">
            {checks.map((c) => (
              <li key={c.label} className={c.ok ? s.ok : s.bad}>
                {c.ok ? <Check size={15} /> : <AlertTriangle size={15} />} {c.label}
              </li>
            ))}
          </ul>
        )}
        <Checkbox label="Default image for this style" description="Used for any fabric without its own image" {...register('isDefault')} />
        <Textarea label="Notes" optional rows={2} placeholder="e.g. photographed on the white wall, morning light" {...register('notes')} />
      </section>
      <div className={s.footer}>
        {asset && (
          <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={() => setConfirm(true)}>
            Delete
          </Button>
        )}
        <div className={s.footerRight}>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {asset ? 'Save' : 'Add image'}
          </Button>
        </div>
      </div>
      <ConfirmDelete
        open={confirm}
        onClose={() => setConfirm(false)}
        name="this garment image"
        consequence="New try-ons will use the style's other images. If it's the last one, try-on turns off for this style."
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
      />
    </form>
  );
}

export default function TryOnAssetsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: qk.adminAssets, queryFn: () => adminCatalogueApi.assets() });
  const { data: opts } = useQuery({ queryKey: qk.adminOptions, queryFn: adminCatalogueApi.options, staleTime: 60_000 });
  const [editing, setEditing] = useState(null); // { asset?, styleId? }

  const makeDefault = useMutation({
    mutationFn: (asset) =>
      adminCatalogueApi.updateAsset(asset._id, {
        style: asset.style._id,
        fabric: asset.fabric?._id || null,
        garmentImageUrl: asset.garmentImageUrl,
        garmentPublicId: asset.garmentPublicId,
        category: asset.category,
        notes: asset.notes,
        isDefault: true,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.adminAssets });
      toast.success('Default image updated.');
    },
    onError: (err) => toast.error(err.message),
  });

  const grouped = useMemo(() => {
    const map = new Map();
    for (const asset of data?.data || []) {
      const key = asset.style?._id || 'deleted';
      if (!map.has(key)) map.set(key, { style: asset.style, assets: [] });
      map.get(key).assets.push(asset);
    }
    return [...map.values()].sort((x, y) => (x.style?.name || '').localeCompare(y.style?.name || ''));
  }, [data]);
  const missing = data?.meta?.missing || [];

  return (
    <div className={a.page}>
      <Seo title="Try-on assets" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Catalogue</p>
          <h1 className={a.title}>Try-on assets</h1>
          <p className={a.muted}>The garment photos the AI dresses customers in. One good photo per style is enough to start.</p>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setEditing({})}>
          Add garment image
        </Button>
      </header>

      <div className={s.assetLayout}>
        <div style={{ display: 'grid', gap: 16 }}>
          {isLoading ? (
            Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={220} radius={12} />)
          ) : grouped.length === 0 ? (
            <EmptyState icon={<Sparkles />} title="No garment images yet" description="Add one for a style and customers can try it on straight away." action={<Button onClick={() => setEditing({})}>Add garment image</Button>} />
          ) : (
            grouped.map(({ style, assets }) => (
              <section key={style?._id || 'deleted'} className={s.styleBlock} aria-label={style?.name || 'Deleted style'}>
                <div className={s.styleBlockHead}>
                  <div>
                    <strong>{style?.name || 'Deleted style'}</strong>{' '}
                    {style && (style.tryOnEnabled ? <Badge tone="success" size="sm">Try-on on</Badge> : <Badge tone="outline" size="sm">Try-on off</Badge>)}
                  </div>
                  {style && (
                    <Button variant="ghost" size="sm" iconLeft={<Plus size={15} />} onClick={() => setEditing({ styleId: style._id })}>
                      Add for a fabric
                    </Button>
                  )}
                </div>
                <ul className={s.assetGrid}>
                  {assets.map((asset) => (
                    <li key={asset._id} className={s.asset}>
                      <button type="button" style={{ all: 'unset', cursor: 'pointer' }} onClick={() => setEditing({ asset })} aria-label="Edit garment image">
                        <img src={assetUrl(imageUrl(asset.garmentImageUrl, { w: 260, h: 346 }))} alt="" loading="lazy" />
                      </button>
                      <span>
                        <strong>{asset.fabric?.name || 'Any fabric'}</strong> · {CATEGORIES.find((c) => c.value === asset.category)?.label}
                      </span>
                      <span className={s.assetActions}>
                        {asset.isDefault ? (
                          <Badge tone="gold" size="sm" icon={<Star size={11} />}>
                            Default
                          </Badge>
                        ) : (
                          <Button variant="link" size="sm" onClick={() => makeDefault.mutate(asset)}>
                            Make default
                          </Button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        <aside className={s.side}>
          {missing.length > 0 && (
            <div className={s.missing} role="status">
              <strong>
                <CircleDashed size={15} aria-hidden="true" /> {missing.length} try-on style{missing.length === 1 ? '' : 's'} without a garment image
              </strong>
              <ul>
                {missing.map((st) => (
                  <li key={st._id}>
                    <Button variant="link" size="sm" onClick={() => setEditing({ styleId: st._id })}>
                      {st.name}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Card>
            <CardHeader title="Photo checklist" description="What the AI needs to dress someone well." />
            <ul className={s.checklist}>
              {GUIDE.map((g) => (
                <li key={g}>
                  <Check size={15} className={s.ok} aria-hidden="true" /> {g}
                </li>
              ))}
              <li>
                <X size={15} className={s.bad} aria-hidden="true" /> Avoid busy backgrounds and folded garments
              </li>
            </ul>
          </Card>
        </aside>
      </div>

      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing?.asset ? 'Edit garment image' : 'Add garment image'} width={560}>
        {editing && <AssetEditor key={editing.asset?._id || editing.styleId || 'new'} asset={editing.asset} styleId={editing.styleId} opts={opts} onDone={() => setEditing(null)} />}
      </Drawer>
    </div>
  );
}
