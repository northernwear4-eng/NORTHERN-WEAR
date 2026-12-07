import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CreditCard, Download, Search } from 'lucide-react';
import { PAYMENT_STATUS, PAYMENT_STATUS_LABELS } from '@northwear/shared/constants';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { useDebounced } from '@/hooks/useDebounced';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Badge, Button, EmptyState, Input, Select, Table } from '@/components/ui';
import s from './commerce.module.scss';

const TONE = { success: 'success', pending: 'gold', failed: 'outline', abandoned: 'outline', refunded: 'neutral' };

export default function PaymentsPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounced(q);
  const [exporting, setExporting] = useState(false);
  const page = Number(params.get('page') || 1);
  const sortParam = params.get('sort') || '-createdAt';

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    if (k !== 'page') next.delete('page');
    setParams(next, { replace: k === 'q' });
  };
  useEffect(() => {
    if ((params.get('q') || '') !== debouncedQ) setParam('q', debouncedQ);
  }, [debouncedQ]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useMemo(
    () => ({ page, limit: 25, sort: sortParam, q: params.get('q') || undefined, status: params.get('status') || undefined, from: params.get('from') || undefined, to: params.get('to') || undefined }),
    [page, sortParam, params]
  );
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminPayments(query), queryFn: () => adminCommerceApi.payments(query), placeholderData: keepPreviousData });

  const columns = [
    { key: 'createdAt', header: 'Date', sortable: true, cell: (p) => formatDate(p.paidAt || p.createdAt, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) },
    { key: 'ref', header: 'Reference', hideable: true, cell: (p) => <code className={s.mutedSmall}>{p.ref}</code> },
    {
      key: 'customer',
      header: 'Customer',
      cell: (p) => (
        <span className={s.stack}>
          <span>{p.customer?.name || '–'}</span>
          <span className={s.mutedSmall}>{p.customer?.email}</span>
        </span>
      ),
    },
    { key: 'order', header: 'Order', cell: (p) => (p.order ? <PrefetchLink to={`/admin/orders/${p.order.id}`} className={s.rowLink}>{p.order.orderNo}</PrefetchLink> : '–') },
    { key: 'kind', header: 'For', hideable: true, cell: (p) => (p.kind === 'balance' ? 'Balance' : p.kind === 'order' ? 'Order' : p.purpose) },
    { key: 'method', header: 'Method', hideable: true, cell: (p) => p.method },
    { key: 'amount', header: 'Amount', sortable: true, align: 'right', cell: (p) => <strong>{formatNaira(p.amount)}</strong> },
    { key: 'status', header: 'Status', cell: (p) => <Badge tone={TONE[p.status]} title={p.failure || undefined}>{p.statusLabel}</Badge> },
  ];

  const exportCsv = async () => {
    setExporting(true);
    try {
      await adminCommerceApi.paymentsCsv(query);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={s.page}>
      <Seo title="Payments" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Commerce</p>
          <h1 className={s.title}>Payments</h1>
        </div>
        <Button variant="secondary" iconLeft={<Download size={15} />} loading={exporting} onClick={exportCsv}>
          Export CSV
        </Button>
      </header>
      <div className={s.filters}>
        <Input aria-label="Search payments" placeholder="Reference or order number" prefix={<Search size={16} />} type="search" value={q} onChange={(e) => setQ(e.target.value)} className={s.searchField} />
        <Select aria-label="Status" value={params.get('status') || ''} onChange={(e) => setParam('status', e.target.value)} placeholder="Any status" options={PAYMENT_STATUS.values.map((v) => ({ value: v, label: PAYMENT_STATUS_LABELS[v] }))} />
        <Input aria-label="From" type="date" value={params.get('from') || ''} onChange={(e) => setParam('from', e.target.value)} className={s.dateField} />
        <Input aria-label="To" type="date" value={params.get('to') || ''} onChange={(e) => setParam('to', e.target.value)} className={s.dateField} />
      </div>
      {data?.meta && (
        <p className={s.total}>
          Received in this view <strong>{formatNaira(data.meta.received)}</strong> from {data.meta.receivedCount} {data.meta.receivedCount === 1 ? 'payment' : 'payments'}
        </p>
      )}
      {isError ? (
        <EmptyState title="Couldn’t load payments" action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : (
        <Table
          caption="Payments"
          columns={columns}
          rows={data?.data || []}
          loading={isLoading}
          sort={{ key: sortParam.replace(/^-/, ''), dir: sortParam.startsWith('-') ? 'desc' : 'asc' }}
          onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
          storageKey="admin-payments"
          empty={<EmptyState compact icon={<CreditCard />} title="No payments match" />}
          pagination={data && { ...data.meta, onPageChange: (p) => setParam('page', String(p)) }}
        />
      )}
    </div>
  );
}
