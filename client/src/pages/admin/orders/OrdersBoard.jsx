import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { AlertCircle, Ruler, Scissors, Wallet } from 'lucide-react';
import { ORDER_ACTIVE_STATUSES, ORDER_STATUS_LABELS } from '@northwear/shared/constants';
import { formatNaira } from '@/lib/format';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Kanban } from '@/components/admin/Kanban';
import { STAGE_ICONS } from '@/components/orders/OrderTimeline';
import { useMoveOrder } from './useMoveOrder';
import s from '../commerce.module.scss';

export const BOARD_COLUMNS = [...ORDER_ACTIVE_STATUSES, 'delivered'];
const COLUMNS = BOARD_COLUMNS.map((id) => ({ id, label: ORDER_STATUS_LABELS[id], icon: STAGE_ICONS[id], ...(id === 'delivered' ? { note: 'Last 14 days', muted: true } : {}) }));
const shortDate = (d) => new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' }).format(new Date(d));
const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

function CardBody({ order, linked }) {
  const overdue = order.dueDate && new Date(order.dueDate) < new Date() && !['ready', 'delivered'].includes(order.status);
  return (
    <>
      <div className={s.cardTop}>
        {linked ? (
          <PrefetchLink to={`/admin/orders/${order.id}`} className={s.cardNo}>
            {order.orderNo}
          </PrefetchLink>
        ) : (
          <span className={s.cardNo}>{order.orderNo}</span>
        )}
        {order.dueDate && order.status !== 'delivered' && (
          <span className={clsx(s.cardDue, overdue && s.cardOverdue)} title={overdue ? 'Past the promised date' : 'Promised date'}>
            {overdue && <AlertCircle size={12} aria-hidden="true" />}
            {shortDate(order.dueDate)}
          </span>
        )}
      </div>
      <p className={s.cardCustomer}>{order.customer}</p>
      <p className={s.cardItems}>
        {order.items[0]}
        {order.items.length > 1 ? ` +${order.items.length - 1}` : ''}
      </p>
      <div className={s.cardFoot}>
        {order.awaitingMeasurements && order.status !== 'delivered' && (
          <span className={s.flagGold} title="Measurements still needed">
            <Ruler size={12} aria-hidden="true" /> Measurements
          </span>
        )}
        {order.awaitingFabric && order.status !== 'delivered' && (
          <span className={s.flagGold} title="The customer's own fabric hasn't arrived">
            <Scissors size={12} aria-hidden="true" /> Fabric
          </span>
        )}
        {order.balanceDue > 0 && (
          <span className={s.flagAccent} title="Balance still to pay">
            <Wallet size={12} aria-hidden="true" /> {formatNaira(order.balanceDue)}
          </span>
        )}
        <span className={s.cardStaff}>
          {order.assignedStaff
            ?.filter((x) => x.name)
            .map((x) => (
              <span key={x.id} title={`${x.name}, ${x.title}`}>
                {initials(x.name)}
              </span>
            ))}
        </span>
      </div>
    </>
  );
}

/** Production board: one column per workshop stage. */
export function OrdersBoard({ rows }) {
  const move = useMoveOrder();
  const navigate = useNavigate();
  const onMove = useCallback((order, status) => move.mutate({ order, status }), [move]);
  return (
    <Kanban
      columns={COLUMNS}
      items={rows}
      columnOf={(o) => o.status}
      labelOf={(o) => o.orderNo}
      noun="orders"
      renderCard={(o, { floating }) => <CardBody order={o} linked={!floating} />}
      onOpen={(o) => navigate(`/admin/orders/${o.id}`)}
      onMove={onMove}
    />
  );
}
