import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Tags, Trash2 } from 'lucide-react';
import { PRODUCT_UNITS, PRODUCT_UNIT_PLURALS } from '@northwear/shared/constants';
import { marketCategoryInput } from '@northwear/shared/schemas';
import { adminMarketApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { Seo } from '@/components/layout/Seo';
import {
  Badge,
  Button,
  Checkbox,
  Drawer,
  EmptyState,
  Input,
  Select,
  Table,
  Textarea,
} from '@/components/ui';
import { AdminImageField, ConfirmDelete } from '../catalogue/shared';
import a from '../admin.module.scss';
import s from './marketAdmin.module.scss';

const UNIT_OPTIONS = PRODUCT_UNITS.values.map((u) => ({
  value: u,
  label: `By the ${u} (${PRODUCT_UNIT_PLURALS[u]})`,
}));

const toForm = (c, nextOrder) => ({
  name: c?.name || '',
  slug: c?.slug || '',
  description: c?.description || '',
  image: c?.image || null,
  defaultUnit: c?.defaultUnit || 'piece',
  order: c?.order ?? nextOrder,
  published: c?.published ?? true,
});

function CategoryEditor({ category, nextOrder, onDone }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const { register, handleSubmit, watch, setValue, setError, formState } = useForm({
    resolver: zodResolver(marketCategoryInput),
    defaultValues: toForm(category, nextOrder),
  });
  const errors = formState.errors;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'market'] });
    qc.invalidateQueries({ queryKey: ['public', 'market'] });
  };
  const save = useMutation({
    mutationFn: (body) =>
      category
        ? adminMarketApi.updateCategory(category.id, body)
        : adminMarketApi.createCategory(body),
    onSuccess: (doc) => {
      refresh();
      toast.success(category ? 'Category saved.' : `${doc.name} added. Now give it some products.`);
      onDone();
    },
    onError: (err) =>
      !applyServerErrors(err, setError) && setError('root', { message: err.message }),
  });
  const remove = useMutation({
    mutationFn: () => adminMarketApi.removeCategory(category.id),
    onSuccess: () => {
      refresh();
      toast.success(`${category.name} deleted.`);
      onDone();
    },
    onError: (err) => {
      setConfirm(false);
      toast.error(err.message);
    },
  });
  const image = watch('image');

  return (
    <form onSubmit={handleSubmit((body) => save.mutate(body))} className={s.drawerForm} noValidate>
      {errors.root && (
        <p className={s.formError} role="alert">
          {errors.root.message}
        </p>
      )}
      <Input
        label="Name"
        required
        placeholder="Lace"
        error={errors.name?.message}
        {...register('name')}
      />
      <Input
        label="Web address"
        optional
        prefix="/market/c/"
        placeholder="made from the name"
        error={errors.slug?.message}
        {...register('slug')}
      />
      <Textarea
        label="Description"
        optional
        rows={3}
        placeholder="French, Swiss and beaded lace for brides and Friday best."
        hint="Shown at the top of the shelf."
        error={errors.description?.message}
        {...register('description')}
      />
      <AdminImageField
        folder="market"
        single
        value={image ? [image] : []}
        onChange={(v) => setValue('image', v[0] || null, { shouldDirty: true })}
        label="Shelf photo"
        hint="Shown on the Market’s front page. Landscape works best."
      />
      <div className={s.row2}>
        <Select
          label="Usually sold"
          hint="New products here start with this."
          options={UNIT_OPTIONS}
          {...register('defaultUnit')}
        />
        <Input
          label="Position"
          type="number"
          inputMode="numeric"
          min={0}
          hint="Lower comes first."
          error={errors.order?.message}
          {...register('order')}
        />
      </div>
      <Checkbox
        label="Show in the Market"
        description="Hidden shelves keep their products, but shoppers can’t browse them."
        {...register('published')}
      />
      <div className={s.footer}>
        {category && (
          <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={() => setConfirm(true)}>
            Delete
          </Button>
        )}
        <div className={s.footerRight}>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {category ? 'Save' : 'Add category'}
          </Button>
        </div>
      </div>
      <ConfirmDelete
        open={confirm}
        onClose={() => setConfirm(false)}
        name={category?.name}
        what="category"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        consequence={
          category?.productCount
            ? `It still has ${category.productCount} products. Move them to another category first.`
            : 'The shelf disappears from the Market.'
        }
      />
    </form>
  );
}

export default function MarketCategoriesPage() {
  const { data = [], isLoading } = useQuery({
    queryKey: qk.adminMarketCategories,
    queryFn: adminMarketApi.categories,
  });
  const [editing, setEditing] = useState(null);
  const columns = [
    {
      key: 'name',
      header: 'Category',
      cell: (c) => (
        <span className={s.productCell}>
          {c.image?.url ? (
            <img src={c.image.url} alt="" loading="lazy" />
          ) : (
            <span className={s.noImg} aria-hidden="true" />
          )}
          <span>
            <span className={a.strong}>{c.name}</span>
            <span className={a.mutedSmall}>/market/c/{c.slug}</span>
          </span>
        </span>
      ),
    },
    { key: 'productCount', header: 'Products', align: 'right', cell: (c) => c.productCount },
    { key: 'defaultUnit', header: 'Sold by', cell: (c) => `the ${c.defaultUnit}` },
    { key: 'order', header: 'Position', align: 'right', cell: (c) => c.order },
    {
      key: 'published',
      header: 'Status',
      cell: (c) =>
        c.published ? (
          <Badge tone="success" size="sm">
            Shown
          </Badge>
        ) : (
          <Badge tone="outline" size="sm">
            Hidden
          </Badge>
        ),
    },
  ];
  const nextOrder = data.length ? Math.max(...data.map((c) => c.order || 0)) + 1 : 0;

  return (
    <div className={a.page}>
      <Seo title="Market categories" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Market</p>
          <h1 className={a.title}>Categories</h1>
          <p className={a.muted}>
            The shelves shoppers browse. A shelf with no live products stays out of sight until it
            has one.
          </p>
        </div>
        <Button iconLeft={<Plus size={16} />} onClick={() => setEditing('new')}>
          Add category
        </Button>
      </header>
      <Table
        caption="Market categories"
        columns={columns}
        rows={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        onRowClick={setEditing}
        empty={
          <EmptyState
            compact
            icon={<Tags />}
            title="No categories yet"
            description="Start with the shelves you know: Ready to wear, Shadda, Lace, Caps."
            action={<Button onClick={() => setEditing('new')}>Add the first one</Button>}
          />
        }
      />
      <Drawer
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? 'New category' : editing?.name}
        width={520}
      >
        {editing && (
          <CategoryEditor
            key={editing.id || 'new'}
            category={editing === 'new' ? null : editing}
            nextOrder={nextOrder}
            onDone={() => setEditing(null)}
          />
        )}
      </Drawer>
    </div>
  );
}
