import { useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { ArrowLeft, ExternalLink, Plus, Trash2, X } from 'lucide-react';
import { PRODUCT_UNITS, PRODUCT_UNIT_PLURALS, unitLabel } from '@northwear/shared/constants';
import { productInput } from '@northwear/shared/schemas';
import { adminMarketApi, qk } from '@/lib/endpoints';
import { applyServerErrors } from '@/lib/forms';
import { formatNaira } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import {
  Button,
  Checkbox,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { AdminImageField, ConfirmDelete } from '../catalogue/shared';
import a from '../admin.module.scss';
import s from './marketAdmin.module.scss';

const UNIT_OPTIONS = PRODUCT_UNITS.values.map((u) => ({
  value: u,
  label: `Per ${unitLabel(u)} (sold in ${PRODUCT_UNIT_PLURALS[u]})`,
}));
/** Ready-made option sets, so a new jalabiya is four taps, not four rows of typing. */
const PRESETS = {
  Size: ['S', 'M', 'L', 'XL', 'XXL'],
  'Children’s size': ['2–3 yrs', '4–5 yrs', '6–7 yrs', '8–9 yrs', '10–12 yrs'],
  'Cap size': ['56 cm', '57 cm', '58 cm', '59 cm', '60 cm'],
};

/** Product → form. Lists the API keeps as arrays (details, tags) are edited as plain text. */
const toForm = (p) => ({
  name: p?.name || '',
  slug: p?.slug || '',
  category: p?.category?._id || p?.category || '',
  summary: p?.summary || '',
  description: p?.description || '',
  detailsText: (p?.details || []).join('\n'),
  images: p?.images || [],
  price: p?.price ?? '',
  compareAtPrice: p?.compareAtPrice ?? '',
  unit: p?.unit || 'piece',
  minQty: p?.minQty ?? 1,
  stock: p?.stock ?? 0,
  variants: (p?.variants || []).map((v) => ({
    _id: v._id,
    label: v.label,
    sku: v.sku || '',
    stock: v.stock ?? 0,
    price: v.price ?? '',
  })),
  variantLabel: p?.variantLabel || 'Size',
  tagsText: (p?.tags || []).join(', '),
  featured: p?.featured ?? false,
  published: p?.published ?? true,
});

const lines = (v) =>
  String(v || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
const commaList = (v) => [
  ...new Set(
    String(v || '')
      .split(',')
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
  ),
];

/**
 * Validates the form through the shared schema, mapping list errors back onto their text boxes.
 * `variantsOn` is a ref: options are only checked while "comes in sizes" is ticked.
 */
function makeResolver(variantsOn) {
  const zr = zodResolver(productInput);
  return async (values, ctx, opts) => {
    const { detailsText, tagsText, ...rest } = values;
    const body = {
      ...rest,
      details: lines(detailsText),
      tags: commaList(tagsText),
      variants: variantsOn.current ? rest.variants : [],
    };
    const result = await zr(body, ctx, opts);
    if (result.errors.details) result.errors.detailsText = result.errors.details;
    if (result.errors.tags) result.errors.tagsText = result.errors.tags;
    return result;
  };
}

function VariantsEditor({ control, register, errors, setValue, watch, unit }) {
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'variants',
    keyName: 'key',
  });
  const label = watch('variantLabel') || 'Option';
  return (
    <div className={s.variants}>
      <div className={s.row2}>
        <Input
          label="They differ by"
          placeholder="Size, Colour, Length"
          hint="Shoppers see “Choose a size”."
          error={errors.variantLabel?.message}
          {...register('variantLabel')}
        />
        {fields.length === 0 && (
          <div className={s.presets}>
            <p className={s.presetsLabel}>Quick start</p>
            <div className={s.presetBtns}>
              {Object.entries(PRESETS).map(([name, opts]) => (
                <Button
                  key={name}
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setValue('variantLabel', 'Size');
                    replace(opts.map((o) => ({ label: o, sku: '', stock: 0, price: '' })));
                  }}
                >
                  {name}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
      {fields.length > 0 && (
        <div className={s.variantHead} aria-hidden="true">
          <span>{label}</span>
          <span>In stock</span>
          <span>Own price</span>
          <span>SKU</span>
          <span />
        </div>
      )}
      <ul className={s.variantList}>
        {fields.map((f, i) => {
          const e = errors.variants?.[i] || {};
          return (
            <li key={f.key} className={s.variantRow}>
              <Input
                label={label}
                className={s.vLabel}
                placeholder="e.g. XL"
                error={e.label?.message}
                {...register(`variants.${i}.label`)}
              />
              <Input
                label="In stock"
                type="number"
                inputMode="numeric"
                min={0}
                suffix={unitLabel(unit, 2)}
                error={e.stock?.message}
                {...register(`variants.${i}.stock`)}
              />
              <Input
                label="Own price"
                optional
                prefix="₦"
                type="number"
                inputMode="numeric"
                placeholder="Same"
                error={e.price?.message}
                {...register(`variants.${i}.price`)}
              />
              <Input
                label="SKU"
                optional
                placeholder="—"
                error={e.sku?.message}
                {...register(`variants.${i}.sku`)}
              />
              <button
                type="button"
                className={s.iconDanger}
                onClick={() => remove(i)}
                aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}
              >
                <X size={16} />
              </button>
            </li>
          );
        })}
      </ul>
      {errors.variants?.message && <p className={s.fieldError}>{errors.variants.message}</p>}
      <Button
        variant="ghost"
        size="sm"
        iconLeft={<Plus size={15} />}
        onClick={() => append({ label: '', sku: '', stock: 0, price: '' })}
        className={s.addVariant}
      >
        Add a {label.toLowerCase()}
      </Button>
    </div>
  );
}

function ProductForm({ product, categories }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isNew = !product;
  const variantsOn = useRef(!!product?.variants?.length);
  const [hasVariants, setHasVariants] = useState(variantsOn.current);
  const [resolver] = useState(() => makeResolver(variantsOn));
  const [confirm, setConfirm] = useState(false);
  const leaving = useRef(false); // set once saved or deleted, so the unsaved-changes guard stands aside
  const unitChosen = useRef(!!product); // a new product's unit follows its category until someone picks one

  const { register, handleSubmit, watch, setValue, setError, control, formState } = useForm({
    resolver,
    defaultValues: toForm(product),
  });
  const errors = formState.errors;
  const unit = watch('unit');
  const price = Number(watch('price')) || 0;
  const categoryId = watch('category');

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'market'] });
    qc.invalidateQueries({ queryKey: ['public', 'market'] });
  };
  const save = useMutation({
    mutationFn: (body) =>
      isNew ? adminMarketApi.createProduct(body) : adminMarketApi.updateProduct(product._id, body),
    onSuccess: (doc) => {
      refresh();
      toast.success(isNew ? `${doc.name} added to the Market.` : 'Saved.', {
        action: doc.published
          ? {
              label: 'View in shop',
              onClick: () => window.open(`/market/${doc.slug}`, '_blank', 'noopener'),
            }
          : undefined,
      });
      qc.setQueryData(qk.adminMarketProduct(doc.id), doc);
      leaving.current = true;
      navigate('/admin/market');
    },
    onError: (err) =>
      !applyServerErrors(err, setError) && setError('root', { message: err.message }),
  });
  const remove = useMutation({
    mutationFn: () => adminMarketApi.removeProduct(product._id),
    onSuccess: () => {
      refresh();
      toast.success(`${product.name} removed from the Market. Past orders keep their copy.`);
      leaving.current = true;
      navigate('/admin/market', { replace: true });
    },
    onError: (err) => toast.error(err.message),
  });

  // Leaving with unsaved changes asks first (but not after a successful save).
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      formState.isDirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname
  );

  const submit = handleSubmit(
    ({ detailsText, tagsText, ...rest }) => {
      if (hasVariants && !rest.variants.length) {
        setError('variants', { message: 'Add at least one option, or untick “comes in sizes”.' });
        return;
      }
      save.mutate({
        ...rest,
        details: lines(detailsText),
        tags: commaList(tagsText),
        variants: hasVariants ? rest.variants : [],
        variantLabel: rest.variantLabel || undefined,
      });
    },
    () => toast.error('Some details need a look. They’re marked in red.')
  );

  const onCategory = (e) => {
    const id = e.target.value;
    setValue('category', id, { shouldDirty: true, shouldValidate: !!errors.category });
    // A new product starts with the category's usual unit: shadda by the yard, caps by the piece.
    const cat = categories.find((c) => c.id === id);
    if (cat && !unitChosen.current) setValue('unit', cat.defaultUnit || 'piece');
  };

  return (
    <form onSubmit={submit} className={s.editor} noValidate>
      {errors.root && (
        <p className={s.formError} role="alert">
          {errors.root.message}
        </p>
      )}

      <div className={s.editorMain}>
        <section className={s.card}>
          <h2 className={s.cardTitle}>The basics</h2>
          <Input
            label="Name"
            required
            placeholder="Midnight Shadda"
            error={errors.name?.message}
            {...register('name')}
          />
          <div className={s.row2}>
            <Select
              label="Category"
              required
              placeholder="Choose…"
              value={categoryId}
              onChange={onCategory}
              error={errors.category?.message}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Input
              label="Web address"
              optional
              prefix="/market/"
              placeholder="made from the name"
              error={errors.slug?.message}
              {...register('slug')}
            />
          </div>
          <Input
            label="One-line summary"
            optional
            placeholder="Getzner shadda with a deep sheen, for babban riga."
            hint="Shown under the name and in link previews."
            error={errors.summary?.message}
            {...register('summary')}
          />
          <Textarea
            label="Description"
            optional
            rows={6}
            placeholder="What it is, how it feels, how it wears. Leave a blank line between paragraphs."
            error={errors.description?.message}
            {...register('description')}
          />
          <Textarea
            label="Details"
            optional
            rows={4}
            placeholder={'One per line, e.g.\n100% cotton\nMachine wash cold'}
            hint="Shown as a short list."
            error={errors.detailsText?.message}
            {...register('detailsText')}
          />
        </section>

        <section className={s.card}>
          <h2 className={s.cardTitle}>Photos</h2>
          <AdminImageField
            folder="market"
            max={10}
            value={watch('images')}
            onChange={(v) => setValue('images', v, { shouldDirty: true })}
            label="Product photos"
            hint="The first is the cover. Daylight, a plain background, and one close-up of the cloth sell best."
          />
          {errors.images?.message && <p className={s.fieldError}>{errors.images.message}</p>}
        </section>

        <section className={s.card}>
          <h2 className={s.cardTitle}>Price and how it’s sold</h2>
          <div className={s.row2}>
            <Select
              label="Sold"
              options={UNIT_OPTIONS}
              error={errors.unit?.message}
              {...register('unit', { onChange: () => (unitChosen.current = true) })}
            />
            <Input
              label="Smallest order"
              type="number"
              inputMode="numeric"
              min={1}
              suffix={unitLabel(unit, 2)}
              hint={unit === 'yard' ? 'Most lace sells from 5 yards; shadda from 2.' : 'Usually 1.'}
              error={errors.minQty?.message}
              {...register('minQty')}
            />
          </div>
          <div className={s.row2}>
            <Input
              label={`Price per ${unitLabel(unit)}`}
              required
              prefix="₦"
              type="number"
              inputMode="numeric"
              min={0}
              error={errors.price?.message}
              {...register('price')}
            />
            <Input
              label="“Was” price"
              optional
              prefix="₦"
              type="number"
              inputMode="numeric"
              min={0}
              hint="Shown struck through, for a reduction."
              error={errors.compareAtPrice?.message}
              {...register('compareAtPrice')}
            />
          </div>
          {price > 0 && unit === 'yard' && (
            <p className={a.mutedSmall}>
              A 5-yard length comes to {formatNaira(price * 5)}; 10 yards to{' '}
              {formatNaira(price * 10)}.
            </p>
          )}
        </section>

        <section className={s.card}>
          <h2 className={s.cardTitle}>Stock</h2>
          <Checkbox
            label="It comes in sizes, colours or lengths"
            description="Each option keeps its own stock, and can have its own price."
            checked={hasVariants}
            onChange={(e) => {
              variantsOn.current = e.target.checked;
              setHasVariants(e.target.checked);
            }}
          />
          {!hasVariants && product?.variants?.length > 0 && (
            <p className={s.warnNote} role="status">
              Saving removes its {product.variants.length} options. Enter the total stock below.
            </p>
          )}
          {hasVariants ? (
            <VariantsEditor
              control={control}
              register={register}
              errors={errors}
              setValue={setValue}
              watch={watch}
              unit={unit}
            />
          ) : (
            <Input
              label="In stock"
              type="number"
              inputMode="numeric"
              min={0}
              suffix={unitLabel(unit, 2)}
              className={s.narrow}
              hint="Sales come off automatically when payment arrives."
              error={errors.stock?.message}
              {...register('stock')}
            />
          )}
        </section>
      </div>

      <aside className={s.editorSide}>
        <section className={s.card}>
          <h2 className={s.cardTitle}>In the shop</h2>
          <Checkbox
            label="Live in the Market"
            description="Untick to hide it while you finish."
            {...register('published')}
          />
          <Checkbox
            label="Staff pick"
            description="Shown first, with a small flag."
            {...register('featured')}
          />
          <Input
            label="Search words"
            optional
            placeholder="kaftan, white, friday"
            hint="Separate with commas."
            error={errors.tagsText?.message}
            {...register('tagsText')}
          />
          {product?.published && product.slug && (
            <Button
              variant="link"
              size="sm"
              href={`/market/${product.slug}`}
              target="_blank"
              rel="noreferrer"
              iconRight={<ExternalLink size={14} />}
            >
              See it in the shop
            </Button>
          )}
        </section>
        {product && (
          <section className={s.card}>
            <h2 className={s.cardTitle}>History</h2>
            <p className={a.mutedSmall}>
              {product.soldCount || 0} sold so far.
              {product.updatedBy?.name ? ` Last changed by ${product.updatedBy.name}.` : ''}
            </p>
          </section>
        )}
      </aside>

      <div className={s.saveBar}>
        {product && (
          <Button variant="ghost" iconLeft={<Trash2 size={16} />} onClick={() => setConfirm(true)}>
            Delete
          </Button>
        )}
        <div className={s.saveRight}>
          <Button variant="ghost" to="/admin/market" className={s.hidePhone}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {isNew ? 'Add to the Market' : 'Save changes'}
          </Button>
        </div>
      </div>

      <ConfirmDelete
        open={confirm}
        onClose={() => setConfirm(false)}
        name={product?.name}
        what="product"
        loading={remove.isPending}
        onConfirm={() => remove.mutate()}
        consequence="It leaves the Market straight away and comes out of any bags. Orders already placed keep their copy."
      />
      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        size="sm"
        title="Leave without saving?"
        description="Your changes to this product will be lost."
        footer={
          <>
            <Button variant="ghost" onClick={() => blocker.reset?.()}>
              Keep editing
            </Button>
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>
              Leave
            </Button>
          </>
        }
      />
    </form>
  );
}

export default function ProductEditPage() {
  const { id } = useParams();
  const isNew = !id;
  const product = useQuery({
    queryKey: qk.adminMarketProduct(id),
    queryFn: () => adminMarketApi.product(id),
    enabled: !isNew,
  });
  const { data: categories, isLoading: catsLoading } = useQuery({
    queryKey: qk.adminMarketCategories,
    queryFn: adminMarketApi.categories,
    staleTime: 60_000,
  });

  let body;
  if ((!isNew && product.isLoading) || catsLoading) body = <Skeleton height={520} radius={12} />;
  else if (!isNew && product.isError)
    body = (
      <EmptyState
        title="We couldn’t open that product"
        description={product.error.message}
        action={<Button to="/admin/market">Back to products</Button>}
      />
    );
  else if (!categories?.length)
    body = (
      <EmptyState
        title="Add a category first"
        description="Every product sits on a shelf: “Ready to wear”, “Lace”, “Caps”. Create one, then come back."
        action={<Button to="/admin/market-categories">Add a category</Button>}
      />
    );
  else
    body = (
      <ProductForm
        key={id || 'new'}
        product={isNew ? null : product.data}
        categories={categories}
      />
    );

  return (
    <div className={a.page}>
      <Seo title={isNew ? 'New product' : product.data?.name || 'Product'} noindex />
      <header className={a.head}>
        <div>
          <Button
            variant="link"
            size="sm"
            to="/admin/market"
            iconLeft={<ArrowLeft size={14} />}
            className={s.back}
          >
            All products
          </Button>
          <h1 className={a.title}>{isNew ? 'New product' : product.data?.name || ' '}</h1>
        </div>
      </header>
      {body}
    </div>
  );
}
