/**
 * The signed-in tailor's bench on the admin dashboard: every unfinished order
 * they are on, soonest promised date first, with when it came to them and from
 * whom. Hidden for team members who aren't on the tailoring staff.
 */
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Scissors } from 'lucide-react';
import { adminCommerceApi, qk } from '@/lib/endpoints';
import { formatDate, timeAgo } from '@/lib/format';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { StatusBadge } from '@/components/orders/OrderTimeline';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Img } from '@/components/ui/Img';
import { Skeleton } from '@/components/ui/Skeleton';
import s from './MyWork.module.scss';

const DAY = 86_400_000;

/** "Due tomorrow", "3 days late": how the promised date reads at a glance. */
function dueText(due, status) {
  if (!due) return { text: 'No date yet', tone: 'muted' };
  const date = formatDate(due, { weekday: 'short', day: 'numeric', month: 'short' });
  if (status === 'ready') return { text: `Ready · promised ${date}`, tone: 'ok' };
  const days = Math.ceil((new Date(due).getTime() - Date.now()) / DAY);
  if (days < 0) return { text: `${-days} ${days === -1 ? 'day' : 'days'} late · ${date}`, tone: 'late' };
  if (days === 0) return { text: `Due today · ${date}`, tone: 'soon' };
  if (days <= 2) return { text: `Due ${days === 1 ? 'tomorrow' : 'in 2 days'} · ${date}`, tone: 'soon' };
  return { text: `Due ${date}`, tone: 'muted' };
}

export function MyWork() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminMyWork, queryFn: adminCommerceApi.myWork, refetchInterval: 60_000 });
  if (isLoading) return <Skeleton height={180} radius={12} className={s.gap} />;
  if (isError)
    return (
      <EmptyState
        compact
        title="Couldn't load your work"
        action={
          <Button size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        }
      />
    );
  if (!data?.staffId) return null;
  const items = data.items;

  return (
    <Card as="section" className={s.gap} aria-labelledby="my-work-title">
      <CardHeader
        title={
          <span id="my-work-title" className={s.title}>
            <Scissors size={18} aria-hidden="true" /> My work
            {items.length > 0 && <span className={s.count}>{items.length}</span>}
          </span>
        }
        description={items.length ? 'Orders you are on, soonest promised date first.' : null}
        action={
          items.length > 0 ? (
            <Button to={`/admin/orders?view=table&status=active&staff=${data.staffId}&sort=dueDate`} size="sm" variant="secondary">
              See in Orders
            </Button>
          ) : null
        }
      />
      {items.length === 0 ? (
        <p className={s.empty}>Nothing on your bench right now. When someone assigns you an order it lands here, and you’ll get an email too.</p>
      ) : (
        <ul className={s.list}>
          {items.map((o) => {
            const due = dueText(o.dueDate, o.status);
            const fresh = o.since && Date.now() - new Date(o.since).getTime() < DAY;
            return (
              <li key={o.id}>
                <PrefetchLink to={`/admin/orders/${o.id}`} className={s.row}>
                  <span className={s.thumb}>
                    <Img src={o.image || undefined} alt="" ratio={1} sizes="56px" />
                  </span>
                  <span className={s.body}>
                    <span className={s.top}>
                      <strong>{o.orderNo}</strong>
                      {fresh && <span className={s.new}>New</span>}
                      <StatusBadge status={o.status} kind={o.kind} />
                    </span>
                    <span className={s.what}>
                      {o.customer} · {o.items.join(', ')}
                    </span>
                    <span className={s.meta}>
                      <span className={clsx(s.due, s[`due_${due.tone}`])}>{due.text}</span>
                      {o.awaitingMeasurements && <span className={s.flag}>Waiting on measurements</span>}
                      {o.awaitingFabric && <span className={s.flag}>Waiting on the customer’s fabric</span>}
                      <span className={s.since}>
                        {o.since ? (
                          <>
                            With you since <time dateTime={o.since}>{formatDate(o.since, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</time> ({timeAgo(o.since)})
                            {o.assignedBy && <> · from {o.assignedBy}</>}
                          </>
                        ) : (
                          'With you'
                        )}
                      </span>
                    </span>
                  </span>
                </PrefetchLink>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
