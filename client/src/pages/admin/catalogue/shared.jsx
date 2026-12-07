import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, X } from 'lucide-react';
import { adminCatalogueApi, qk } from '@/lib/endpoints';
import { assetUrl } from '@/lib/api';
import { uploadFile } from '@/lib/upload';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import s from './catalogueAdmin.module.scss';

/** URL-synced list state (search + page + sort) for an admin catalogue table. */
export function useAdminList(kind, { defaultSort } = {}) {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const page = Number(params.get('page') || 1);
  const sort = params.get('sort') || defaultSort;

  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') || '') === q) return;
      const next = new URLSearchParams(params);
      q ? next.set('q', q) : next.delete('q');
      next.delete('page');
      setParams(next, { replace: true });
    }, 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useMemo(() => ({ page, limit: 20, q: params.get('q') || undefined, sort }), [page, params, sort]);
  const list = useQuery({ queryKey: qk.adminCatalogue(kind, query), queryFn: () => adminCatalogueApi[kind].list(query), placeholderData: keepPreviousData });
  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };
  const tableSort = sort ? { key: sort.replace(/^-/, ''), dir: sort.startsWith('-') ? 'desc' : 'asc' } : undefined;
  return { q, setQ, list, setParam, tableSort, query };
}

/** Create / update / delete for one catalogue kind, keeping every list and public page fresh. */
export function useCatalogueMutations(kind, label, { onSaved } = {}) {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'catalogue'] });
    queryClient.invalidateQueries({ queryKey: ['public'] });
  };
  const save = useMutation({
    mutationFn: ({ id, body }) => (id ? adminCatalogueApi[kind].update(id, body) : adminCatalogueApi[kind].create(body)),
    onSuccess: (doc, { id }) => {
      refresh();
      toast.success(id ? `${label} saved.` : `${label} created.`);
      onSaved?.(doc);
    },
  });
  const remove = useMutation({
    mutationFn: (id) => adminCatalogueApi[kind].remove(id),
    onSuccess: () => {
      refresh();
      toast.success(`${label} deleted.`);
      onSaved?.(null);
    },
    onError: (err) => toast.error(err.message),
  });
  return { save, remove };
}

export function ConfirmDelete({ open, onClose, onConfirm, loading, name, what = 'item', consequence }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={`Delete ${name || `this ${what}`}?`}
      description={consequence || `It disappears from the shop straight away. Existing orders keep their copy.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" loading={loading} onClick={onConfirm}>
            Delete
          </Button>
        </>
      }
    />
  );
}

/**
 * Catalogue photos: drag-drop or pick, uploaded straight to storage with
 * progress, then reorder (first is the cover) and add alt text.
 * value: [{ url, publicId, alt }]
 */
export function AdminImageField({ value = [], onChange, folder, max = 8, label = 'Photos', hint, single }) {
  const [uploads, setUploads] = useState([]); // [{ id, name, progress }]
  const [error, setError] = useState(null);

  async function addFiles(fileList) {
    setError(null);
    const room = single ? 1 : max - value.length;
    if (room <= 0) return setError(`Up to ${max} photos.`);
    const files = [...fileList].slice(0, room);
    let next = single ? [] : [...value];
    for (const file of files) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        setError(`${file.name}: use a JPG, PNG or WebP.`);
        continue;
      }
      const id = crypto.randomUUID();
      setUploads((u) => [...u, { id, name: file.name, progress: 0 }]);
      try {
        const params = await adminCatalogueApi.signature(folder);
        const up = await uploadFile(params, file, { onProgress: (p) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: p } : x))) });
        next = [...next, { url: up.url, publicId: up.publicId, alt: '' }];
        onChange(next);
      } catch (err) {
        setError(err.message);
      } finally {
        setUploads((u) => u.filter((x) => x.id !== id));
      }
    }
  }

  const move = (i, dir) => {
    const next = [...value];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    onChange(next);
  };

  return (
    <div className={s.imageField}>
      <p className={s.fieldLabel}>{label}</p>
      {hint && <p className={s.fieldHint}>{hint}</p>}
      <ul className={s.imageList}>
        {value.map((img, i) => (
          <li key={img.url} className={s.imageItem}>
            <img src={assetUrl(img.url)} alt={img.alt || ''} />
            {i === 0 && !single && <span className={s.cover}>Cover</span>}
            <div className={s.imageTools}>
              {!single && (
                <>
                  <button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowLeft size={14} />
                  </button>
                  <button type="button" aria-label="Move later" disabled={i === value.length - 1} onClick={() => move(i, 1)}>
                    <ArrowRight size={14} />
                  </button>
                </>
              )}
              <button type="button" aria-label="Remove photo" onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <X size={14} />
              </button>
            </div>
            <input
              className={s.altInput}
              placeholder="Describe the photo"
              aria-label={`Alt text for photo ${i + 1}`}
              value={img.alt || ''}
              onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))}
            />
          </li>
        ))}
        {uploads.map((u) => (
          <li key={u.id} className={`${s.imageItem} ${s.uploading}`}>
            <Loader2 className={s.spin} size={20} aria-hidden="true" />
            <span>{u.progress}%</span>
          </li>
        ))}
        {(single ? value.length + uploads.length === 0 : value.length + uploads.length < max) && (
          <li>
            <label
              className={s.addTile}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addFiles(e.dataTransfer.files);
              }}
            >
              <ImagePlus size={20} aria-hidden="true" />
              <span>Add photo</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple={!single} className="visually-hidden" onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />
            </label>
          </li>
        )}
      </ul>
      {error && (
        <p className={s.fieldError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
