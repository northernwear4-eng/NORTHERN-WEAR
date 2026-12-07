import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, ExternalLink, Pencil, Plus } from 'lucide-react';
import { postInput } from '@northwear/shared/schemas';
import { adminSiteApi, qk } from '@/lib/endpoints';
import { formatDate } from '@/lib/format';
import { applyServerErrors } from '@/lib/forms';
import { Markdown } from '@/components/content/Markdown';
import { Badge, Button, Drawer, EmptyState, Input, Skeleton, Tabs, Textarea } from '@/components/ui';
import { AdminImageField, ConfirmDelete } from '../catalogue/shared';
import s from './site.module.scss';
import prose from '@/pages/content/content.module.scss';

const DRAFT_KEY = (id) => `nw-post-draft:${id}`;
const EMPTY = { title: '', excerpt: '', body: '', coverImage: '', coverAlt: '', tags: [], published: false };

/** The story editor: write in Markdown, preview it as readers will see it. Unsaved work is kept in this browser. */
function PostEditor({ post, onSaved, onClose, onDelete }) {
  const id = post?.id || 'new';
  const start = useMemo(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY(id)));
      if (d && (!post || new Date(d.at) > new Date(post.updatedAt))) return { values: d.values, restored: true };
    } catch {
      /* nothing saved */
    }
    return { values: post ? { title: post.title, excerpt: post.excerpt, body: post.body, coverImage: post.coverImage, coverAlt: post.coverAlt, tags: post.tags, published: post.published } : EMPTY, restored: false };
  }, [id, post]);

  const form = useForm({ resolver: zodResolver(postInput), mode: 'onTouched', defaultValues: start.values });
  const { register, handleSubmit, formState, watch, setValue, setError, reset } = form;
  const e = formState.errors;
  const values = watch();
  const [tagText, setTagText] = useState((start.values.tags || []).join(', '));
  const [view, setView] = useState('write');

  // Keep unsaved changes in this browser, a moment after each keystroke.
  useEffect(() => {
    if (!formState.isDirty) return undefined;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY(id), JSON.stringify({ at: new Date().toISOString(), values }));
      } catch {
        /* storage full or private mode */
      }
    }, 600);
    return () => clearTimeout(t);
  }, [values, formState.isDirty, id]);

  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (body) => (post ? adminSiteApi.updatePost(post.id, body) : adminSiteApi.createPost(body)),
    onSuccess: (saved) => {
      localStorage.removeItem(DRAFT_KEY(id));
      qc.invalidateQueries({ queryKey: ['admin', 'site', 'posts'] });
      qc.invalidateQueries({ queryKey: ['public', 'posts'] });
      qc.removeQueries({ queryKey: qk.post(saved.slug) });
      reset(values);
      toast.success(saved.published ? 'Published' : 'Draft saved', { description: saved.published ? 'It’s live in the journal.' : 'Only you can see it until it’s published.' });
      onSaved(saved);
    },
    onError: (err) => {
      if (!applyServerErrors(err, setError)) toast.error('That didn’t save', { description: err.message });
    },
  });

  const submit = (publish) =>
    handleSubmit((v) => save.mutate({ ...v, published: publish }), () => toast.error('A few things need a look first'))();

  const setTags = (text) => {
    setTagText(text);
    const tags = [...new Set(text.split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 6);
    setValue('tags', tags, { shouldDirty: true });
  };

  const discard = () => {
    localStorage.removeItem(DRAFT_KEY(id));
    onClose();
  };

  return (
    <form className={s.editor} onSubmit={(ev) => ev.preventDefault()} noValidate>
      {start.restored && (
        <p className={s.restored} role="status">
          We kept your unsaved changes from last time.{' '}
          <button type="button" className={s.linkBtn} onClick={() => (localStorage.removeItem(DRAFT_KEY(id)), reset(post ? { ...EMPTY, ...post } : EMPTY), setTagText((post?.tags || []).join(', ')))}>
            Start again from the {post ? 'saved version' : 'beginning'}
          </button>
        </p>
      )}
      <Input label="Title" maxLength={140} error={e.title?.message} {...register('title')} />
      <Textarea label="Summary" hint="One or two sentences for the journal page and search results." rows={2} maxLength={300} error={e.excerpt?.message} {...register('excerpt')} />
      <AdminImageField
        single
        folder="journal"
        label="Cover photo"
        hint="Landscape, at least 1600px wide."
        value={values.coverImage ? [{ url: values.coverImage, alt: values.coverAlt }] : []}
        onChange={(v) => setValue('coverImage', v[0]?.url || '', { shouldDirty: true, shouldValidate: formState.isSubmitted })}
      />
      {e.coverImage && <p className={s.rowError}>{e.coverImage.message}</p>}
      <Input label="Describe the photo" hint="For people using screen readers, and for search engines." error={e.coverAlt?.message} {...register('coverAlt')} />
      <Input label="Topics" optional hint="Separate with commas, e.g. Craft, Sallah" value={tagText} onChange={(ev) => setTags(ev.target.value)} />

      <div className={s.bodyField}>
        <Tabs
          variant="pills"
          value={view}
          onChange={setView}
          items={[
            {
              id: 'write',
              label: 'Write',
              content: (
                <Textarea
                  label="Story"
                  rows={18}
                  maxLength={40000}
                  className={s.bodyArea}
                  hint="## for a heading, **bold**, *italic*, > for a quote, - for a list, [text](/link) for a link."
                  error={e.body?.message}
                  {...register('body')}
                />
              ),
            },
            {
              id: 'preview',
              label: 'Preview',
              content: values.body?.trim() ? <Markdown className={`${prose.prose} ${s.preview}`}>{values.body}</Markdown> : <p className={s.footnote}>Nothing written yet.</p>,
            },
          ]}
        />
      </div>

      <div className={s.editorFoot}>
        <div className={s.settingActions}>
          {onDelete && (
            <Button variant="ghost" onClick={onDelete}>
              Delete
            </Button>
          )}
          <Button variant="ghost" onClick={discard}>
            {formState.isDirty ? 'Discard changes' : 'Close'}
          </Button>
        </div>
        <div className={s.settingActions}>
          {post?.published && (
            <Button variant="secondary" href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" iconRight={<ExternalLink size={14} />}>
              View
            </Button>
          )}
          {!post?.published && (
            <Button variant="secondary" loading={save.isPending && !save.variables?.published} onClick={() => submit(false)}>
              Save draft
            </Button>
          )}
          {post?.published && (
            <Button variant="secondary" loading={save.isPending && !save.variables?.published} onClick={() => submit(false)}>
              Unpublish
            </Button>
          )}
          <Button loading={save.isPending && save.variables?.published} onClick={() => submit(true)}>
            {post?.published ? 'Save changes' : 'Publish'}
          </Button>
        </div>
      </div>
    </form>
  );
}

export default function JournalAdmin() {
  const [params, setParams] = useSearchParams();
  const editing = params.get('post');
  const [status, setStatus] = useState('');
  const [confirm, setConfirm] = useState(false);
  const qc = useQueryClient();
  const query = { status: status || undefined, limit: 50, sort: '-updatedAt' };
  const list = useQuery({ queryKey: qk.adminPosts(query), queryFn: () => adminSiteApi.posts(query), placeholderData: keepPreviousData });
  const one = useQuery({ queryKey: qk.adminPost(editing), queryFn: () => adminSiteApi.post(editing), enabled: !!editing && editing !== 'new' });

  const open = (id) => {
    const next = new URLSearchParams(params);
    if (id) next.set('post', id);
    else next.delete('post');
    setParams(next, { replace: true });
  };
  const remove = useMutation({
    mutationFn: () => adminSiteApi.removePost(editing),
    onSuccess: () => {
      toast.success('Story deleted');
      setConfirm(false);
      qc.invalidateQueries({ queryKey: ['admin', 'site', 'posts'] });
      qc.invalidateQueries({ queryKey: ['public', 'posts'] });
      open(null);
    },
    onError: (e) => toast.error(e.message),
  });

  const posts = list.data?.data || [];
  const post = editing && editing !== 'new' ? one.data : null;

  return (
    <div className={s.stack}>
      <div className={s.listHead}>
        <div className={s.chips} role="group" aria-label="Show">
          {[
            ['', 'All'],
            ['published', 'Published'],
            ['draft', 'Drafts'],
          ].map(([v, l]) => (
            <button key={v} type="button" className={s.chip} aria-pressed={status === v} onClick={() => setStatus(v)}>
              {l}
            </button>
          ))}
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => open('new')}>
          New story
        </Button>
      </div>

      {list.isLoading && <Skeleton height={240} radius={12} />}
      {list.isError && <EmptyState title="We couldn’t load the journal" action={<Button onClick={() => list.refetch()}>Try again</Button>} />}
      {list.data && !posts.length && (
        <EmptyState icon={<BookOpen />} title={status === 'draft' ? 'No drafts' : 'No stories yet'} description="Write about a fabric, a client’s wedding or a day at the workshop." action={<Button onClick={() => open('new')}>Write the first one</Button>} />
      )}
      {posts.length > 0 && (
        <ul className={s.rows}>
          {posts.map((p) => (
            <li key={p.id} className={s.row}>
              <img src={p.coverImage} alt="" className={s.rowThumb} loading="lazy" />
              <div className={s.rowMain}>
                <p className={s.rowTitle}>{p.title}</p>
                <p className={s.rowMeta}>
                  {p.published ? <Badge tone="success">Published {formatDate(p.publishedAt)}</Badge> : <Badge>Draft</Badge>}
                  <span>Edited {formatDate(p.updatedAt)}</span>
                  {p.tags.length > 0 && <span>{p.tags.join(', ')}</span>}
                </p>
              </div>
              <Button size="sm" variant="ghost" iconLeft={<Pencil size={14} />} onClick={() => open(p.id)} aria-label={`Edit ${p.title}`}>
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Drawer open={!!editing} onClose={() => open(null)} title={editing === 'new' ? 'New story' : 'Edit story'} width={760}>
        {editing === 'new' && <PostEditor key="new" onSaved={(p) => open(p.id)} onClose={() => open(null)} />}
        {editing && editing !== 'new' && (one.isLoading ? <Skeleton height={480} /> : post ? <PostEditor key={post.id + post.updatedAt} post={post} onSaved={() => one.refetch()} onClose={() => open(null)} onDelete={() => setConfirm(true)} /> : <EmptyState compact title="We couldn’t find that story" />)}
      </Drawer>
      <ConfirmDelete open={confirm} onClose={() => setConfirm(false)} onConfirm={() => remove.mutate()} loading={remove.isPending} name={post?.title ? `“${post.title}”` : null} what="story" consequence="It comes off the journal straight away. Links to it will show “story not found”." />
    </div>
  );
}
