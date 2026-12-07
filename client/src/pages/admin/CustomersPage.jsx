import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Mail, Phone, Search, Users } from 'lucide-react';
import { APPOINTMENT_STATUS_LABELS } from '@northwear/shared/constants';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { useDebounced } from '@/hooks/useDebounced';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Avatar, Badge, Drawer, EmptyState, Input, Skeleton, Table, Button } from '@/components/ui';
import { StatusBadge } from '@/components/orders/OrderTimeline';
import s from './commerce.module.scss';

function CustomerDetail({ id }) {
  const { data: c, isLoading, isError } = useQuery({ queryKey: qk.adminCustomer(id), queryFn: () => adminCommerceApi.customer(id) });
  if (isLoading) return <Skeleton height={400} radius={12} />;
  if (isError) return <EmptyState compact title="Couldn’t load this customer" />;
  return (
    <div className={s.drawerBody}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <Avatar name={c.name} size={56} />
        <div>
          <p className={s.panelTitle}>{c.name}</p>
          <p className={s.contact}>
            {c.phone && (
              <a href={`tel:${c.phone}`}>
                <Phone size={14} aria-hidden="true" /> {c.phone}
              </a>
            )}
            <a href={`mailto:${c.email}`}>
              <Mail size={14} aria-hidden="true" /> {c.email}
            </a>
          </p>
          <p className={s.mutedSmall}>
            Joined {formatDate(c.createdAt)} · last seen {c.lastLoginAt ? formatDate(c.lastLoginAt) : 'never'}
          </p>
        </div>
      </div>
      <dl className={s.kv}>
        <div>
          <dt>Orders</dt>
          <dd>{c.totals.orders}</dd>
        </div>
        <div>
          <dt>Paid</dt>
          <dd>{formatNaira(c.totals.spent)}</dd>
        </div>
        <div>
          <dt>Owing</dt>
          <dd>{formatNaira(c.totals.balance)}</dd>
        </div>
      </dl>
      <p className={s.mutedSmall}>
        {c.counts.designs} saved designs · {c.counts.wishlist} in wishlist · {c.counts.tryOns} try-ons · {c.counts.reviews} reviews
      </p>

      <div>
        <p className={s.sectionLabel}>Orders</p>
        {c.orders.length ? (
          <ul className={s.miniList}>
            {c.orders.map((o) => (
              <li key={o.id}>
                <span>
                  <PrefetchLink to={`/admin/orders/${o.id}`}>{o.orderNo}</PrefetchLink> <span className={s.mutedSmall}>{o.items.join(', ')}</span>
                </span>
                <StatusBadge status={o.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.mutedSmall}>No orders yet.</p>
        )}
      </div>

      <div>
        <p className={s.sectionLabel}>Measurements</p>
        {c.profiles.length ? (
          <ul className={s.miniList}>
            {c.profiles.map((p) => (
              <li key={p.id}>
                <span>
                  <strong>{p.label}</strong> <span className={s.mutedSmall}>{p.source === 'in_person' ? 'taken here' : 'self-measured'} · {formatDate(p.updatedAt)}</span>
                </span>
                {p.isDefault && <Badge tone="accent">Default</Badge>}
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.mutedSmall}>None saved.</p>
        )}
      </div>

      {c.appointments.length > 0 && (
        <div>
          <p className={s.sectionLabel}>Appointments</p>
          <ul className={s.miniList}>
            {c.appointments.map((a) => (
              <li key={a.id}>
                <span>
                  {a.typeLabel} <span className={s.mutedSmall}>{a.when}</span>
                </span>
                <Badge tone="neutral">{APPOINTMENT_STATUS_LABELS[a.status]}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function CustomersPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounced(q);
  const page = Number(params.get('page') || 1);
  const sortParam = params.get('sort') || '-createdAt';
  const open = params.get('open');

  const setParam = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    if (k !== 'page' && k !== 'open') next.delete('page');
    setParams(next, { replace: k === 'open' || k === 'q' });
  };
  useEffect(() => {
    if ((params.get('q') || '') !== debouncedQ) setParam('q', debouncedQ);
  }, [debouncedQ]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useMemo(() => ({ page, limit: 25, sort: sortParam, q: params.get('q') || undefined }), [page, sortParam, params]);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminCustomers(query), queryFn: () => adminCommerceApi.customers(query), placeholderData: keepPreviousData });

  const columns = [
    {
      key: 'name',
      header: 'Customer',
      sortable: true,
      cell: (c) => (
        <span style={{ display: 'inline-flex', gap: 12, alignItems: 'center' }}>
          <Avatar name={c.name} size={32} />
          <span className={s.stack}>
            <strong>{c.name}</strong>
            <span className={s.mutedSmall}>{c.email}</span>
          </span>
        </span>
      ),
    },
    { key: 'phone', header: 'Phone', hideable: true, cell: (c) => c.phone || '–' },
    { key: 'orders', header: 'Orders', align: 'right', cell: (c) => c.orders },
    { key: 'spent', header: 'Paid', align: 'right', cell: (c) => formatNaira(c.spent) },
    { key: 'balance', header: 'Owing', align: 'right', hideable: true, cell: (c) => (c.balance > 0 ? <span className={s.due}>{formatNaira(c.balance)}</span> : '–') },
    { key: 'lastOrderAt', header: 'Last order', hideable: true, cell: (c) => (c.lastOrderAt ? formatDate(c.lastOrderAt) : '–') },
    { key: 'createdAt', header: 'Joined', sortable: true, hideable: true, cell: (c) => formatDate(c.createdAt) },
  ];

  return (
    <div className={s.page}>
      <Seo title="Customers" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Commerce</p>
          <h1 className={s.title}>Customers</h1>
          <p className={s.muted}>{data ? `${data.meta.total} ${data.meta.total === 1 ? 'customer' : 'customers'}` : ' '}</p>
        </div>
      </header>
      <div className={s.filters}>
        <Input aria-label="Search customers" placeholder="Name, email or phone" prefix={<Search size={16} />} type="search" value={q} onChange={(e) => setQ(e.target.value)} className={s.searchField} />
      </div>
      {isError ? (
        <EmptyState title="Couldn’t load customers" action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : (
        <Table
          caption="Customers"
          columns={columns}
          rows={data?.data || []}
          loading={isLoading}
          sort={{ key: sortParam.replace(/^-/, ''), dir: sortParam.startsWith('-') ? 'desc' : 'asc' }}
          onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
          onRowClick={(c) => setParam('open', c.id)}
          storageKey="admin-customers"
          empty={<EmptyState compact icon={<Users />} title="No customers match" />}
          pagination={data && { ...data.meta, onPageChange: (p) => setParam('page', String(p)) }}
        />
      )}
      <Drawer open={!!open} onClose={() => setParam('open', '')} title="Customer" width={480}>
        {open && <CustomerDetail key={open} id={open} />}
      </Drawer>
    </div>
  );
}
