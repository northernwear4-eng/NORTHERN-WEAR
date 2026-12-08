import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import { ExternalLink, PackagePlus, Plus, Search, Store, Tags } from 'lucide-react';
import { unitLabel } from '@northwear/shared/constants';
import { adminMarketApi, qk } from '@/lib/endpoints';
import { timeAgo } from '@/lib/format';
import { priceText } from '@/lib/market';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState, Input, Modal, Select, Table } from '@/components/ui';
import a from '../admin.module.scss';
import s from './marketAdmin.module.scss';

/** The summary chips double as filters: what needs attention is one tap away. */
const STATUS_CHIPS = [
  { value: '', label: 'All', count: (h) => h.all },
  { value: 'published', label: 'Live', count: (h) => h.published },
  { value: 'hidden', label: 'Hidden', count: (h) => h.all - h.published },
  { value: 'low', label: 'Running low', count: (h) => h.low, tone: 'low' },
  { value: 'out', label: 'Sold out', count: (h) => h.out, tone: 'out' },
];

/** Keeps the admin list and the public shelves in step after any change. */
function useRefreshMarket() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['admin', 'market'] });
    qc.invalidateQueries({ queryKey: ['public', 'market'] });
  };
}

/**
 * Stock-take in one box: after a delivery or a count, type what's on the shelf.
 * Products with sizes or colours get one box per option.
 */
function StockModal({ product, onClose }) {
  const refresh = useRefreshMarket();
  const rows = product.variants?.length
    ? product.variants.map((v) => ({ id: v._id, label: v.label, stock: v.stock }))
    : [{ id: null, label: 'In stock', stock: product.stock }];
  const [values, setValues] = useState(() =>
    Object.fromEntries(rows.map((r) => [r.id || 'all', String(r.stock ?? 0)]))
  );
  const save = useMutation({
    mutationFn: async () => {
      let last = null;
      for (const r of rows) {
        const key = r.id || 'all';
        const next = Number(values[key]);
        if (Number.isInteger(next) && next >= 0 && next !== r.stock)
          last = await adminMarketApi.adjustStock(product.id, {
            ...(r.id && { variant: r.id }),
            set: next,
          });
      }
      return last;
    },
    onSuccess: (doc) => {
      refresh();
      toast.success(doc ? `Stock updated: ${product.name}` : 'Nothing changed.');
      onClose();
    },
    onError: (err) => toast.error(err.message),
  });
  const invalid = Object.values(values).some((v) => v === '' || !/^\d+$/.test(v));
  const unit = unitLabel(product.unit, 2);

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`Stock: ${product.name}`}
      description={`How many ${unit} are on the shelf right now? Sales come off automatically when payment arrives.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} disabled={invalid} onClick={() => save.mutate()}>
            Save stock
          </Button>
        </>
      }
    >
      <form
        className={s.stockForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalid) save.mutate();
        }}
      >
        {rows.map((r, i) => (
          <Input
            key={r.id || 'all'}
            label={
              product.variants?.length
                ? `${product.variantLabel || 'Option'}: ${r.label}`
                : `${unit[0].toUpperCase()}${unit.slice(1)} in stock`
            }
            type="number"
            inputMode="numeric"
            min={0}
            suffix={unit}
            value={values[r.id || 'all']}
            onChange={(e) => setValues((v) => ({ ...v, [r.id || 'all']: e.target.value }))}
            autoFocus={i === 0}
          />
        ))}
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
}

export default function MarketAdminPage() {
  const navigate = useNavigate();
  const refresh = useRefreshMarket();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [stockFor, setStockFor] = useState(null);
  const page = Number(params.get('page') || 1);
  const status = params.get('status') || '';
  const category = params.get('category') || '';

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { replace: true });
  };
  useEffect(() => {
    const t = setTimeout(() => (params.get('q') || '') !== q && setParam('q', q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useMemo(
    () => ({
      page,
      limit: 30,
      ...(params.get('q') && { q: params.get('q') }),
      ...(status && { status }),
      ...(category && { category }),
    }),
    [page, params, status, category]
  );
  const list = useQuery({
    queryKey: qk.adminMarketProducts(query),
    queryFn: () => adminMarketApi.products(query),
    placeholderData: keepPreviousData,
  });
  const { data: categories = [] } = useQuery({
    queryKey: qk.adminMarketCategories,
    queryFn: adminMarketApi.categories,
    staleTime: 60_000,
  });
  const health = list.data?.meta.health;

  const publish = useMutation({
    mutationFn: ({ id, published }) => adminMarketApi.setPublished(id, published),
    onSuccess: (doc) => {
      refresh();
      toast.success(
        doc.published
          ? `${doc.name} is live in the Market.`
          : `${doc.name} is hidden from the Market.`
      );
    },
    onError: (err) => toast.error(err.message),
  });

  const columns = [
    {
      key: 'name',
      header: 'Product',
      cell: (p) => (
        <span className={s.productCell}>
          {p.images?.[0] ? (
            <img src={p.images[0].url} alt="" loading="lazy" />
          ) : (
            <span className={s.noImg} aria-hidden="true" />
          )}
          <span>
            <span className={a.strong}>{p.name}</span>
            <span className={a.mutedSmall}>
              {p.category?.name || 'No category'}
              {p.variants?.length
                ? ` · ${p.variants.length} ${p.variantLabel?.toLowerCase() || 'option'}${p.variants.length === 1 ? '' : 's'}`
                : ''}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      cell: (p) =>
        priceText({
          ...p,
          priceVaries: p.variants?.some((v) => v.price != null && v.price !== p.price),
        }),
    },
    {
      key: 'stock',
      header: 'Stock',
      align: 'right',
      cell: (p) => (
        <button
          type="button"
          className={clsx(s.stockBtn, s[`stock_${p.stockState}`])}
          onClick={(e) => {
            e.stopPropagation();
            setStockFor(p);
          }}
          aria-label={`Change stock for ${p.name}: ${p.totalStock} ${unitLabel(p.unit, p.totalStock)}`}
        >
          {p.stockState === 'out'
            ? 'Sold out'
            : `${p.totalStock} ${unitLabel(p.unit, p.totalStock)}`}
        </button>
      ),
    },
    {
      key: 'published',
      header: 'In the shop',
      cell: (p) => (
        <label className={s.switch} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            role="switch"
            checked={p.published}
            disabled={publish.isPending && publish.variables?.id === p.id}
            onChange={(e) => publish.mutate({ id: p.id, published: e.target.checked })}
            aria-label={`${p.name} is ${p.published ? 'live' : 'hidden'}`}
          />
          <span aria-hidden="true" />
          {p.published ? 'Live' : 'Hidden'}
        </label>
      ),
    },
    {
      key: 'updatedAt',
      header: 'Last change',
      defaultHidden: false,
      cell: (p) => (
        <span className={a.mutedSmall}>
          {timeAgo(p.updatedAt)}
          {p.updatedBy?.name ? ` · ${p.updatedBy.name.split(' ')[0]}` : ''}
        </span>
      ),
    },
  ];

  const rows = list.data?.data || [];
  const filtered = !!(params.get('q') || status || category);

  return (
    <div className={a.page}>
      <Seo title="Market products" noindex />
      <header className={a.head}>
        <div>
          <p className={a.eyebrow}>Market</p>
          <h1 className={a.title}>Products</h1>
          <p className={a.muted}>
            Ready-to-wear, cloth by the yard, caps and accessories. Everything here sells through
            the same bag and checkout.
          </p>
        </div>
        <div className={s.headActions}>
          <Button
            variant="secondary"
            to="/market"
            target="_blank"
            rel="noreferrer"
            iconLeft={<ExternalLink size={16} />}
          >
            View shop
          </Button>
          <Button iconLeft={<Plus size={16} />} to="/admin/market/new">
            Add product
          </Button>
        </div>
      </header>

      {health && (
        <div className={s.chips} role="group" aria-label="Filter by status">
          {STATUS_CHIPS.map((c) => (
            <button
              key={c.value || 'all'}
              type="button"
              className={clsx(
                s.chip,
                status === c.value && s.chipOn,
                c.tone && c.count(health) > 0 && s[`chip_${c.tone}`]
              )}
              aria-pressed={status === c.value}
              onClick={() => setParam('status', c.value)}
            >
              {c.label} <span className={s.chipCount}>{c.count(health)}</span>
            </button>
          ))}
        </div>
      )}

      <div className={s.toolbar}>
        <Input
          aria-label="Search products"
          placeholder="Search by name, tag or SKU"
          prefix={<Search size={16} />}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          type="search"
        />
        <Select
          aria-label="Category"
          value={category}
          onChange={(e) => setParam('category', e.target.value)}
          options={[
            { value: '', label: 'All categories' },
            ...categories.map((c) => ({ value: c.id, label: `${c.name} (${c.productCount})` })),
          ]}
        />
      </div>

      <Table
        caption="Market products"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        loading={list.isLoading}
        onRowClick={(p) => navigate(`/admin/market/${p.id}`)}
        storageKey="admin-market"
        empty={
          filtered ? (
            <EmptyState
              compact
              icon={<Search />}
              title="No products match"
              action={
                <Button
                  variant="secondary"
                  onClick={() => (setQ(''), setParams({}, { replace: true }))}
                >
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              compact
              icon={<Store />}
              title="The Market is empty"
              description={
                categories.length
                  ? 'Add your first product: a kaftan, a bolt of shadda, a cap.'
                  : 'Start with a category (say, “Lace” or “Caps”), then add products to it.'
              }
              action={
                categories.length ? (
                  <Button to="/admin/market/new" iconLeft={<PackagePlus size={16} />}>
                    Add a product
                  </Button>
                ) : (
                  <Button to="/admin/market-categories" iconLeft={<Tags size={16} />}>
                    Add a category
                  </Button>
                )
              }
            />
          )
        }
        pagination={
          list.data && { ...list.data.meta, onPageChange: (p) => setParam('page', String(p)) }
        }
      />
      {stockFor && <StockModal product={stockFor} onClose={() => setStockFor(null)} />}
    </div>
  );
}
