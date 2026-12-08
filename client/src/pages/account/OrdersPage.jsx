import { useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronRight, Package, Ruler, Star } from 'lucide-react';
import { ordersApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, EmptyState, Img, Skeleton, Tabs } from '@/components/ui';
import { StageProgress, StatusBadge } from '@/components/orders/OrderTimeline';
import s from './shop.module.scss';

function OrderRow({ order }) {
  return (
    <li>
      <PrefetchLink to={`/account/orders/${order.id}`} className={s.orderRow}>
        <div className={s.orderImg}>
          <Img src={order.image || undefined} alt="" ratio={4 / 5} sizes="72px" />
        </div>
        <div className={s.orderBody}>
          <div className={s.orderTop}>
            <p className={s.orderNo}>{order.orderNo}</p>
            <StatusBadge status={order.status} kind={order.kind} />
          </div>
          <p className={s.orderItems}>
            {order.items.join(', ')}
            {order.itemCount > order.items.length ? ` (${order.itemCount} pieces)` : ''}
          </p>
          {!['delivered', 'cancelled'].includes(order.status) && <StageProgress status={order.status} kind={order.kind} className={s.orderProgress} />}
          <p className={s.orderMeta}>
            Placed {formatDate(order.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })} · {formatNaira(order.total)}
            {order.balanceDue > 0 && order.status !== 'cancelled' && <strong className={s.due}> · {formatNaira(order.balanceDue)} balance</strong>}
          </p>
          {order.awaitingMeasurements && order.status !== 'cancelled' && (
            <p className={s.orderFlag}>
              <Ruler size={14} aria-hidden="true" /> Waiting for your measurements
            </p>
          )}
          {order.canReview && (
            <p className={s.orderFlag}>
              <Star size={14} aria-hidden="true" /> How did it turn out? Leave a review
            </p>
          )}
        </div>
        <ChevronRight size={18} className={s.chev} aria-hidden="true" />
      </PrefetchLink>
    </li>
  );
}

function OrderList({ status }) {
  const params = { status, limit: 30 };
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.orders(params), queryFn: () => ordersApi.list(params), placeholderData: keepPreviousData });
  if (isLoading)
    return (
      <ul className={s.orderList}>
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <Skeleton height={120} radius={12} />
          </li>
        ))}
      </ul>
    );
  if (isError) return <EmptyState compact title="We couldn’t load your orders" action={<Button onClick={() => refetch()}>Try again</Button>} />;
  const orders = data?.data || [];
  if (!orders.length)
    return status === 'active' ? (
      <EmptyState
        compact
        icon={<Package />}
        title="Nothing on the cutting table"
        description="When you order, you’ll follow every stage here, from cutting to the final press."
        action={<Button to="/collections">Browse styles</Button>}
      />
    ) : (
      <EmptyState compact title="No past orders yet" description="Delivered and cancelled orders will be kept here." />
    );
  return (
    <ul className={s.orderList}>
      {orders.map((o) => (
        <OrderRow key={o.id} order={o} />
      ))}
    </ul>
  );
}

export default function OrdersPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'past' ? 'past' : 'active';
  return (
    <>
      <Seo title="Orders" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Orders</p>
          <h1 className={s.title}>Your orders</h1>
          <p className={s.intro}>Follow each garment through the workshop. We update the timeline the moment your tailor moves it on.</p>
        </div>
      </header>
      <Tabs
        value={tab}
        onChange={(id) => setParams(id === 'past' ? { tab: 'past' } : {}, { replace: true })}
        items={[
          { id: 'active', label: 'In progress', content: <OrderList status="active" /> },
          { id: 'past', label: 'Past orders', content: <OrderList status="past" /> },
        ]}
      />
    </>
  );
}
