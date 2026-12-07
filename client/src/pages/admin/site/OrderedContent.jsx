import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Eye, EyeOff, HelpCircle, Pencil, Plus, Quote, Star } from 'lucide-react';
import { testimonialInput, faqInput } from '@northwear/shared/schemas';
import { FAQ_TOPICS, FAQ_TOPIC_LABELS } from '@northwear/shared/constants';
import { adminSiteApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { Badge, Button, Checkbox, EmptyState, IconButton, Input, Modal, Select, Skeleton, Textarea } from '@/components/ui';
import { ConfirmDelete } from '../catalogue/shared';
import s from './site.module.scss';

/** Testimonials and FAQ: the same list with its own fields. */
const KINDS = {
  testimonials: {
    noun: 'testimonial',
    schema: testimonialInput,
    empty: { name: '', context: '', quote: '', rating: 5, published: true },
    publicKey: ['public', 'testimonials'],
    icon: Quote,
    intro: 'Shown on the home page, in this order. Use real words from real clients, with their permission.',
    title: (t) => t.name,
    body: (t) => `“${t.quote}”`,
    meta: (t) => [t.context, `${t.rating}★`].filter(Boolean).join(' · '),
  },
  faqs: {
    noun: 'question',
    schema: faqInput,
    empty: { question: '', answer: '', topic: 'orders', published: true },
    publicKey: ['public', 'faqs'],
    icon: HelpCircle,
    intro: 'Shown on the FAQ page, grouped by topic and in this order.',
    title: (f) => f.question,
    body: (f) => f.answer,
    meta: (f) => FAQ_TOPIC_LABELS[f.topic],
  },
};

function ItemForm({ kind, item, onDone, onDelete }) {
  const k = KINDS[kind];
  const qc = useQueryClient();
  const form = useForm({ resolver: zodResolver(k.schema), mode: 'onTouched', defaultValues: item ? { ...k.empty, ...item } : k.empty });
  const { register, handleSubmit, formState, setError, watch, setValue } = form;
  const e = formState.errors;
  const save = useMutation({
    mutationFn: (body) => (item ? adminSiteApi.update(kind, item.id, body) : adminSiteApi.create(kind, body)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.adminContent(kind) });
      qc.invalidateQueries({ queryKey: k.publicKey });
      toast.success(item ? 'Saved' : `New ${k.noun} added`);
      onDone();
    },
    onError: (err) => {
      if (!applyServerErrors(err, setError)) toast.error(err.message);
    },
  });

  return (
    <form id={`${kind}-form`} onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className={s.modalForm}>
      {kind === 'testimonials' ? (
        <>
          <Textarea label="What they said" rows={4} maxLength={600} error={e.quote?.message} {...register('quote')} />
          <div className={s.grid2}>
            <Input label="Name" hint="First name and initial is usual" error={e.name?.message} {...register('name')} />
            <Input label="Who they are" optional placeholder="Groom, Kano" error={e.context?.message} {...register('context')} />
          </div>
          <div className={s.stars} role="radiogroup" aria-label="Stars">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={watch('rating') === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setValue('rating', n, { shouldDirty: true })} data-on={watch('rating') >= n || undefined}>
                <Star size={20} aria-hidden="true" />
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <Input label="Question" error={e.question?.message} {...register('question')} />
          <Textarea label="Answer" rows={5} maxLength={2000} error={e.answer?.message} {...register('answer')} />
          <Select label="Topic" options={FAQ_TOPICS.values.map((t) => ({ value: t, label: FAQ_TOPIC_LABELS[t] }))} error={e.topic?.message} {...register('topic')} />
        </>
      )}
      <Checkbox label="Show it on the site" {...register('published')} />
      <div className={s.editorFoot}>
        {onDelete ? (
          <Button variant="ghost" onClick={onDelete}>
            Delete
          </Button>
        ) : (
          <span />
        )}
        <div className={s.settingActions}>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {item ? 'Save' : 'Add'}
          </Button>
        </div>
      </div>
    </form>
  );
}

export default function OrderedContent({ kind }) {
  const k = KINDS[kind];
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null); // item, or 'new'
  const [deleting, setDeleting] = useState(null);
  const key = qk.adminContent(kind);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: key, queryFn: () => adminSiteApi.list(kind) });

  // Optimistic: the list moves at once and goes back if the server says no.
  const reorder = useMutation({
    mutationFn: (ids) => adminSiteApi.reorder(kind, ids),
    onMutate: async (ids) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData(key);
      qc.setQueryData(key, ids.map((id) => before.find((x) => x.id === id)));
      return { before };
    },
    onError: (err, _ids, ctx) => {
      qc.setQueryData(key, ctx.before);
      toast.error('The new order didn’t save', { description: err.message });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: k.publicKey }),
  });
  const toggle = useMutation({
    mutationFn: (item) => adminSiteApi.update(kind, item.id, { ...Object.fromEntries(Object.keys(k.empty).map((f) => [f, item[f]])), published: !item.published }),
    onSuccess: (saved) => {
      qc.setQueryData(key, (old) => old?.map((x) => (x.id === saved.id ? saved : x)));
      qc.invalidateQueries({ queryKey: k.publicKey });
      toast.success(saved.published ? 'Showing on the site' : 'Hidden from the site');
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (item) => adminSiteApi.remove(kind, item.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: k.publicKey });
      toast.success('Deleted');
      setDeleting(null);
      setEditing(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const move = (i, dir) => {
    const ids = data.map((x) => x.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    reorder.mutate(ids);
  };

  const Icon = k.icon;
  return (
    <div className={s.stack}>
      <div className={s.listHead}>
        <p className={s.footnote}>{k.intro}</p>
        <Button iconLeft={<Plus size={16} />} onClick={() => setEditing('new')}>
          Add {k.noun}
        </Button>
      </div>
      {isLoading && <Skeleton height={240} radius={12} />}
      {isError && <EmptyState title="We couldn’t load this list" action={<Button onClick={() => refetch()}>Try again</Button>} />}
      {data && !data.length && <EmptyState icon={<Icon />} title={`No ${k.noun}s yet`} action={<Button onClick={() => setEditing('new')}>Add the first</Button>} />}
      {data?.length > 0 && (
        <ol className={s.rows}>
          {data.map((item, i) => (
            <li key={item.id} className={s.row} data-hidden={!item.published || undefined}>
              <div className={s.reorder}>
                <IconButton label={`Move “${k.title(item)}” up`} size="sm" disabled={i === 0 || reorder.isPending} onClick={() => move(i, -1)}>
                  <ArrowUp size={15} />
                </IconButton>
                <IconButton label={`Move “${k.title(item)}” down`} size="sm" disabled={i === data.length - 1 || reorder.isPending} onClick={() => move(i, 1)}>
                  <ArrowDown size={15} />
                </IconButton>
              </div>
              <div className={s.rowMain}>
                <p className={s.rowTitle}>{k.title(item)}</p>
                <p className={s.rowBody}>{k.body(item)}</p>
                <p className={s.rowMeta}>
                  {!item.published && <Badge>Hidden</Badge>}
                  <span>{k.meta(item)}</span>
                </p>
              </div>
              <div className={s.rowActions}>
                <IconButton label={item.published ? 'Hide from the site' : 'Show on the site'} onClick={() => toggle.mutate(item)}>
                  {item.published ? <Eye size={16} /> : <EyeOff size={16} />}
                </IconButton>
                <IconButton label={`Edit “${k.title(item)}”`} onClick={() => setEditing(item)}>
                  <Pencil size={16} />
                </IconButton>
              </div>
            </li>
          ))}
        </ol>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? `New ${k.noun}` : `Edit ${k.noun}`} size="md">
        {editing && <ItemForm key={editing === 'new' ? 'new' : editing.id} kind={kind} item={editing === 'new' ? null : editing} onDone={() => setEditing(null)} onDelete={editing !== 'new' ? () => setDeleting(editing) : undefined} />}
      </Modal>
      <ConfirmDelete open={!!deleting} onClose={() => setDeleting(null)} onConfirm={() => remove.mutate(deleting)} loading={remove.isPending} what={k.noun} consequence="It comes off the site straight away. To keep it for later, hide it instead." />
    </div>
  );
}
