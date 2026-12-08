import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { m as motion } from 'framer-motion';
import { AlertCircle, CalendarPlus, Clock, Package, Ruler } from 'lucide-react';
import {
  ORDER_STAGES,
  APPOINTMENT_TYPE_LABELS,
  MARKET_ORDER_STAGES,
  statusLabel,
} from '@northwear/shared/constants';
import { checkoutApi, ordersApi, qk } from '@/lib/endpoints';
import { formatNaira, formatDate } from '@/lib/format';
import { downloadIcs } from '@/lib/ics';
import { whatsappLink } from '@/config/site';
import { AnimatedCheck } from '@/components/commerce/AnimatedCheck';
import { Seo } from '@/components/layout/Seo';
import { Button, Skeleton } from '@/components/ui';
import { STAGE_ICONS } from '@/components/orders/OrderTimeline';
import { formatSlot } from '@/components/booking/SlotPicker';
import s from './complete.module.scss';

const WAIT_MS = 90_000;

function Waiting({ slow }) {
  return (
    <div className={s.state} role="status" aria-live="polite">
      <span className={s.spinner} aria-hidden="true" />
      <h1 className={s.title}>
        {slow ? 'Still confirming with Paystack' : 'Confirming your payment'}
      </h1>
      <p className={s.lead}>
        {slow
          ? 'Paystack hasn’t told us yet. This sometimes takes a minute with bank transfers. You can safely leave this page: your order will appear in your account and we’ll email you the moment it’s confirmed.'
          : 'This usually takes a few seconds. Please keep this page open.'}
      </p>
      {slow && (
        <div className={s.actions}>
          <Button to="/account/orders">Go to my orders</Button>
        </div>
      )}
    </div>
  );
}

function Failed({ payment }) {
  const closed = payment.status === 'abandoned';
  return (
    <div className={s.state}>
      <span className={s.bad} aria-hidden="true">
        <AlertCircle size={34} />
      </span>
      <h1 className={s.title}>
        {closed ? 'Payment not completed' : 'The payment didn’t go through'}
      </h1>
      <p className={s.lead}>
        {closed
          ? 'The payment window was closed before it finished.'
          : 'Your bank or card declined it.'}{' '}
        Nothing was charged and your bag is just as you left it.
      </p>
      <div className={s.actions}>
        <Button to={payment.kind === 'balance' ? '/account/orders' : '/checkout'}>
          {payment.kind === 'balance' ? 'Back to my orders' : 'Try again'}
        </Button>
        <Button
          variant="ghost"
          href={whatsappLink(
            `Salam, my payment didn’t go through${payment.ref ? ` (ref ${payment.ref})` : ''}.`
          )}
          target="_blank"
          rel="noreferrer"
        >
          Ask us on WhatsApp
        </Button>
      </div>
    </div>
  );
}

function Confirmed({ payment, order }) {
  const balance = payment.kind === 'balance';
  const appt = order?.appointment;
  const firstStage =
    order?.status === 'awaiting_measurements' ? 'awaiting_measurements' : 'received';
  const market = order?.kind === 'market';
  // Market-only orders are packed, not made: their journey is three steps.
  const preview = market
    ? MARKET_ORDER_STAGES
    : [firstStage, ...ORDER_STAGES.filter((st) => st !== 'received')].slice(0, 6);

  return (
    <div className={s.state}>
      <AnimatedCheck />
      <p className={s.eyebrow}>{balance ? 'Balance paid' : 'Order confirmed'}</p>
      <h1 className={s.title}>
        {balance
          ? 'Thank you. You’re all paid up.'
          : market
            ? 'Thank you. We’re packing your order.'
            : 'Thank you. Your tailor has it from here.'}
      </h1>
      <p className={s.lead}>
        Order <strong>{payment.order.orderNo}</strong> · {formatNaira(payment.amount)} paid
        {order?.contact?.email ? (
          <>
            . A receipt is on its way to <strong>{order.contact.email}</strong>.
          </>
        ) : (
          '.'
        )}
      </p>

      {order && !balance && (
        <div className={s.card}>
          <h2 className={s.cardTitle}>What happens next</h2>
          <ol className={s.stages}>
            {preview.map((stage, i) => {
              const Icon = STAGE_ICONS[stage];
              return (
                <motion.li
                  key={stage}
                  className={i === 0 ? s.stageNow : undefined}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.9 + i * 0.07 }}
                >
                  <span className={s.stageIcon} aria-hidden="true">
                    <Icon size={15} />
                  </span>
                  <span>{statusLabel(stage, order.kind)}</span>
                  {i === 0 && <span className={s.now}>Now</span>}
                </motion.li>
              );
            })}
          </ol>
          {order.dueDate && (
            <p className={s.meta}>
              <Clock size={15} aria-hidden="true" />{' '}
              {market ? 'Ready to collect or send out around' : 'Expected ready around'}{' '}
              <strong>
                {formatDate(order.dueDate, { weekday: 'long', day: 'numeric', month: 'long' })}
              </strong>
              . We’ll message you at every stage.
            </p>
          )}
          {order.awaitingMeasurements && !appt && (
            <p className={s.meta}>
              <Ruler size={15} aria-hidden="true" /> We’ll start cutting as soon as we have the
              measurements. You can add them from your order page.
            </p>
          )}
          {order.balanceDue > 0 && (
            <p className={s.meta}>
              <Package size={15} aria-hidden="true" /> The balance of{' '}
              <strong>{formatNaira(order.balanceDue)}</strong> is due when it’s ready.
            </p>
          )}
        </div>
      )}

      {appt && !balance && (
        <div className={s.card}>
          <h2 className={s.cardTitle}>{APPOINTMENT_TYPE_LABELS[appt.type]}</h2>
          <p className={s.meta}>
            <CalendarPlus size={15} aria-hidden="true" /> <strong>{formatSlot(appt.start)}</strong>
            {appt.type === 'home_visit'
              ? ` at ${appt.address?.line1 || 'your address'}`
              : ` at ${appt.location || 'the workshop'}`}
          </p>
          <Button
            variant="secondary"
            size="sm"
            iconLeft={<CalendarPlus size={15} />}
            onClick={() =>
              downloadIcs({
                uid: appt.id,
                title: `North Wear: ${APPOINTMENT_TYPE_LABELS[appt.type]}`,
                start: appt.start,
                end: appt.end,
                location: appt.type === 'home_visit' ? appt.address?.line1 : appt.location,
                description: `Order ${order.orderNo}`,
                url: `${window.location.origin}/account/orders/${order.id}`,
              })
            }
          >
            Add to calendar
          </Button>
        </div>
      )}

      <div className={s.actions}>
        <Button to={`/account/orders/${payment.order.id}`}>Track my order</Button>
        {!balance && (
          <Button variant="ghost" to="/collections">
            Keep browsing
          </Button>
        )}
      </div>
    </div>
  );
}

export default function CompletePage() {
  const [params] = useSearchParams();
  const ref = params.get('ref');
  const qc = useQueryClient();
  const started = useRef(Date.now());
  const [slow, setSlow] = useState(false);

  const payment = useQuery({
    queryKey: qk.payment(ref),
    queryFn: () => checkoutApi.payment(ref),
    enabled: !!ref,
    refetchInterval: (q) => {
      const p = q.state.data;
      if (p?.order || ['failed', 'abandoned', 'reversed'].includes(p?.status)) return false;
      return Date.now() - started.current > WAIT_MS ? 10_000 : 1500;
    },
  });
  const p = payment.data;
  const orderId = p?.order?.id;
  const order = useQuery({
    queryKey: qk.order(orderId),
    queryFn: () => ordersApi.get(orderId),
    enabled: !!orderId,
  });

  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 20_000);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!orderId) return;
    qc.invalidateQueries({ queryKey: qk.cart });
    qc.invalidateQueries({ queryKey: ['me', 'orders'] });
    qc.removeQueries({ queryKey: qk.checkout });
  }, [orderId, qc]);

  let body;
  if (!ref) body = <Failed payment={{ status: 'abandoned' }} />;
  else if (payment.isError) body = <Failed payment={{ status: 'failed', kind: 'order', ref }} />;
  else if (!p) body = <Waiting />;
  else if (p.order)
    body = order.isLoading ? (
      <Skeleton height={420} radius={12} />
    ) : (
      <Confirmed payment={p} order={order.data} />
    );
  else if (['failed', 'abandoned', 'reversed'].includes(p.status)) body = <Failed payment={p} />;
  else body = <Waiting slow={slow} />;

  return (
    <div className={s.page}>
      <Seo title={p?.order ? 'Order confirmed' : 'Confirming payment'} noindex />
      {body}
    </div>
  );
}
