import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import { Columns3, Download, Package, Rows3, Search } from 'lucide-react';
import { ORDER_STATUS, ORDER_STATUS_LABELS, PAYMENT_PLAN_LABELS } from '@northwear/shared/constants';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { useDebounced } from '@/hooks/useDebounced';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, EmptyState, Input, Select, Skeleton, Table } from '@/components/ui';
import { StatusBadge } from '@/components/orders/OrderTimeline';
import { OrdersBoard } from './OrdersBoard';
import s from '../commerce.module.scss';

const VIEW_KEY = 'nw-admin-orders-view';
const STATUS_OPTIONS = [{ value: 'active', label: 'All in progress' }, ...ORDER_STATUS.values.map((v) => ({ value: v, label: ORDER_STATUS_LABELS[v] }))];

function BulkStatus({ ids, onDone }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState('');
  const bulk = useMutation({
    mutationFn: () => adminCommerceApi.bulkStatus({ ids, status }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      qc.invalidateQueries({ queryKey: qk.adminCommerceStats });
      if (r.updated.length) toast.success(`${r.updated.length} ${r.updated.length === 1 ? 'order' : 'orders'} moved to ${ORDER_STATUS_LABELS[status]}`);
      if (r.failed.length) toast.error(`${r.failed.length} couldn’t move`, { description: [...new Set(r.failed.map((f) => f.message))].join(' ') });
      setStatus('');
      onDone();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <span className={s.bulk}>
      <Select aria-label="New status for selected orders" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Move to…" options={ORDER_STATUS.values.map((v) => ({ value: v, label: ORDER_STATUS_LABELS[v] }))} />
      <Button size="sm" disabled={!status} loading={bulk.isPending} onClick={() => bulk.mutate()}>
        Apply
      </Button>
    </span>
  );
}

/** Narrow the table to one tailor's work: who is holding what. */
function TailorFilter({ value, onChange }) {
  const { data: staff = [] } = useQuery({ queryKey: qk.adminStaff, queryFn: adminCommerceApi.staff, staleTime: 5 * 60_000 });
  return <Select aria-label="Tailor" value={value} onChange={(e) => onChange(e.target.value)} placeholder="Any tailor" options={staff.map((st) => ({ value: st.id, label: st.name }))} />;
}

function OrdersTable({ params, setParam }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState(new Set());
  const page = Number(params.get('page') || 1);
  const sortParam = params.get('sort') || '-createdAt';
  const query = useMemo(
    () => ({
      page,
      limit: 25,
      sort: sortParam,
      q: params.get('q') || undefined,
      status: params.get('status') || undefined,
      plan: params.get('plan') || undefined,
      balance: params.get('balance') || undefined,
      staff: params.get('staff') || undefined,
      from: params.get('from') || undefined,
      to: params.get('to') || undefined,
    }),
    [params, page, sortParam]
  );
  const { data, isLoading, isFetching, isError, refetch } = useQuery({ queryKey: qk.adminOrders(query), queryFn: () => adminCommerceApi.orders(query), placeholderData: keepPreviousData });
  const [exporting, setExporting] = useState(false);

  const columns = [
    { key: 'orderNo', header: 'Order', sortable: true, cell: (o) => (
        <PrefetchLink to={`/admin/orders/${o.id}`} className={s.rowLink} onClick={(e) => e.stopPropagation()}>
          {o.orderNo}
        </PrefetchLink>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      cell: (o) => (
        <span className={s.stack}>
          <span>{o.customer}</span>
          <span className={s.mutedSmall}>{o.phone}</span>
        </span>
      ),
    },
    { key: 'items', header: 'Garments', hideable: true, cell: (o) => <span className={s.clip}>{o.items.join(', ')}</span> },
    { key: 'status', header: 'Stage', sortable: true, cell: (o) => <StatusBadge status={o.status} kind={o.kind} /> },
    { key: 'assignedStaff', header: 'With', hideable: true, cell: (o) => (o.assignedStaff?.length ? <span className={s.clip}>{o.assignedStaff.map((st) => st.name).join(', ')}</span> : <span className={s.mutedSmall}>Nobody yet</span>) },
    { key: 'total', header: 'Total', sortable: true, align: 'right', cell: (o) => formatNaira(o.total) },
    { key: 'balanceDue', header: 'Balance', sortable: true, align: 'right', hideable: true, cell: (o) => (o.balanceDue > 0 ? <span className={s.due}>{formatNaira(o.balanceDue)}</span> : <span className={s.mutedSmall}>Paid</span>) },
    { key: 'paymentPlan', header: 'Plan', hideable: true, defaultHidden: true, cell: (o) => PAYMENT_PLAN_LABELS[o.paymentPlan] },
    { key: 'dueDate', header: 'Due', sortable: true, hideable: true, cell: (o) => (o.dueDate ? formatDate(o.dueDate, { day: 'numeric', month: 'short' }) : '–') },
    { key: 'createdAt', header: 'Placed', sortable: true, hideable: true, cell: (o) => formatDate(o.createdAt, { day: 'numeric', month: 'short' }) },
  ];

  const exportCsv = async () => {
    setExporting(true);
    try {
      await adminCommerceApi.ordersCsv(query);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setExporting(false);
    }
  };

  if (isError) return <EmptyState title="Couldn’t load orders" description="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />;
  return (
    <>
      <div className={s.tableTools}>
        <p className={s.mutedSmall}>{data ? `${data.meta.total} ${data.meta.total === 1 ? 'order' : 'orders'}` : ' '}</p>
        <Button size="sm" variant="secondary" iconLeft={<Download size={15} />} loading={exporting} onClick={exportCsv}>
          Export CSV
        </Button>
      </div>
      <div style={{ opacity: isFetching && !isLoading ? 0.7 : 1, transition: 'opacity 150ms' }}>
        <Table
          caption="Orders"
          columns={columns}
          rows={data?.data || []}
          loading={isLoading}
          sort={{ key: sortParam.replace(/^-/, ''), dir: sortParam.startsWith('-') ? 'desc' : 'asc' }}
          onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
          selectable
          selected={selected}
          onSelectedChange={setSelected}
          bulkActions={(ids) => <BulkStatus ids={ids} onDone={() => setSelected(new Set())} />}
          storageKey="admin-orders"
          onRowClick={(o) => navigate(`/admin/orders/${o.id}`)}
          empty={<EmptyState compact icon={<Package />} title="No orders match" description="Try clearing a filter." />}
          pagination={data && { ...data.meta, onPageChange: (p) => setParam('page', String(p)) }}
        />
      </div>
    </>
  );
}

export default function OrdersAdminPage() {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState(() => params.get('view') || localStorage.getItem(VIEW_KEY) || 'board');
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounced(q);
  const board = useQuery({ queryKey: qk.adminBoard, queryFn: adminCommerceApi.board, enabled: view === 'board', refetchInterval: 30_000 });

  useEffect(() => localStorage.setItem(VIEW_KEY, view), [view]);
  useEffect(() => {
    if ((params.get('q') || '') === debouncedQ) return;
    const next = new URLSearchParams(params);
    debouncedQ ? next.set('q', debouncedQ) : next.delete('q');
    next.delete('page');
    setParams(next, { replace: true });
  }, [debouncedQ]); // eslint-disable-line react-hooks/exhaustive-deps

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };
  const switchView = (v) => {
    setView(v);
    setParam('view', v);
  };

  const boardRows = useMemo(() => {
    const rows = board.data || [];
    const needle = debouncedQ.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((r) => [r.orderNo, r.customer, r.phone, ...r.items].join(' ').toLowerCase().includes(needle));
  }, [board.data, debouncedQ]);

  return (
    <div className={clsx(s.page, view === 'board' && s.pageWide)}>
      <Seo title="Orders" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Commerce</p>
          <h1 className={s.title}>Orders</h1>
        </div>
        <div className={s.viewToggle} role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'board'} onClick={() => switchView('board')}>
            <Columns3 size={16} aria-hidden="true" /> Board
          </button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => switchView('table')}>
            <Rows3 size={16} aria-hidden="true" /> Table
          </button>
        </div>
      </header>

      <div className={s.filters}>
        <Input aria-label="Search orders" placeholder="Order number, name, phone or garment" prefix={<Search size={16} />} value={q} onChange={(e) => setQ(e.target.value)} type="search" className={s.searchField} />
        {view === 'table' && (
          <>
            <Select aria-label="Stage" value={params.get('status') || ''} onChange={(e) => setParam('status', e.target.value)} placeholder="Any stage" options={STATUS_OPTIONS} />
            <Select aria-label="Payment plan" value={params.get('plan') || ''} onChange={(e) => setParam('plan', e.target.value)} placeholder="Any plan" options={Object.entries(PAYMENT_PLAN_LABELS).map(([value, label]) => ({ value, label }))} />
            <TailorFilter value={params.get('staff') || ''} onChange={(v) => setParam('staff', v)} />
            <Select
              aria-label="Balance"
              value={params.get('balance') || ''}
              onChange={(e) => setParam('balance', e.target.value)}
              placeholder="Any balance"
              options={[
                { value: 'due', label: 'Balance due' },
                { value: 'clear', label: 'Paid in full' },
              ]}
            />
            <Input aria-label="Placed from" type="date" value={params.get('from') || ''} onChange={(e) => setParam('from', e.target.value)} className={s.dateField} />
            <Input aria-label="Placed to" type="date" value={params.get('to') || ''} onChange={(e) => setParam('to', e.target.value)} className={s.dateField} />
          </>
        )}
      </div>

      {view === 'board' ? (
        board.isLoading ? (
          <div className={s.board}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={420} radius={12} style={{ flex: '0 0 272px' }} />
            ))}
          </div>
        ) : board.isError ? (
          <EmptyState title="Couldn’t load the board" description="Check your connection and try again." action={<Button onClick={() => board.refetch()}>Try again</Button>} />
        ) : (
          <OrdersBoard rows={boardRows} />
        )
      ) : (
        <OrdersTable params={params} setParam={setParam} />
      )}
    </div>
  );
}
