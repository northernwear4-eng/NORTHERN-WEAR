/**
 * The business over a period: money in by source, orders, enrolments and new
 * customers, each compared with the period before; then where open orders are
 * sitting, what sells, and how recruitment is moving. Admins only.
 * Recharts loads with this file, so the dashboard shell stays light.
 */
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { ANALYTICS_PERIODS, ANALYTICS_PERIOD_LABELS, APPLICATION_STATUS_LABELS, ORDER_STATUS_LABELS } from '@northwear/shared/constants';
import { adminSiteApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import t from './TryOnStatsPanel.module.scss';
import s from './BusinessPanel.module.scss';

/** Fixed order: colour follows the source, whatever the numbers do. */
const SOURCES = [
  { key: 'orders', label: 'Tailoring', color: 'var(--chart-1)' },
  { key: 'academy', label: 'Academy fees', color: 'var(--chart-2)' },
  { key: 'tryOn', label: 'Try-on credits', color: 'var(--chart-3)' },
];
const SHORT = { '7d': '7 days', '30d': '30 days', '90d': '90 days', '12m': '12 months' };

const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const span = (b, period) => {
  if (period === '12m') return monthFmt.format(new Date(`${b.from}T00:00:00Z`));
  if (b.from === b.to) return dayFmt.format(new Date(`${b.from}T00:00:00Z`));
  return `${dayFmt.format(new Date(`${b.from}T00:00:00Z`))} – ${dayFmt.format(new Date(`${b.to}T00:00:00Z`))}`;
};

/** ₦1,250,000 → "₦1.3m", ₦45,000 → "₦45k": axis ticks only; everywhere else shows the full figure. */
function compactNaira(n) {
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}m`;
  if (n >= 1000) return `₦${Math.round(n / 1000)}k`;
  return `₦${n}`;
}

/** "↑ 12% on the previous 30 days", told in words as well as the arrow. */
function Change({ now, before, period }) {
  if (!before) return <span className={s.change}>{now ? `Nothing in the ${SHORT[period]} before` : '–'}</span>;
  const pct = Math.round(((now - before) / before) * 100);
  const Icon = pct > 0 ? ArrowUpRight : pct < 0 ? ArrowDownRight : Minus;
  const words = pct === 0 ? 'Same as' : `${Math.abs(pct)}% ${pct > 0 ? 'up on' : 'down on'}`;
  return (
    <span className={s.change} data-dir={pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'}>
      <Icon size={14} aria-hidden="true" /> {words} the {SHORT[period]} before
    </span>
  );
}

function MoneyTooltip({ active, payload, period }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className={t.tooltip}>
      <p className={t.tooltipDate}>{span(row, period)}</p>
      {SOURCES.map((src) => (
        <p key={src.key}>
          <span className={t.key} style={{ background: src.color }} /> {src.label} <strong>{formatNaira(row[src.key])}</strong>
        </p>
      ))}
      <p className={s.tooltipTotal}>
        Total <strong>{formatNaira(row.total)}</strong>
      </p>
    </div>
  );
}

/** A labelled bar list: the label and the number carry the meaning, the bar the proportion. */
function BarList({ rows, empty }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.some((r) => r.value)) return <p className={s.none}>{empty}</p>;
  return (
    <ul className={t.bars}>
      {rows.map((r) => (
        <li key={r.key}>
          {r.to ? (
            <PrefetchLink to={r.to} className={`${t.barName} ${s.barLink}`}>
              {r.label}
            </PrefetchLink>
          ) : (
            <span className={t.barName}>{r.label}</span>
          )}
          <span className={t.barTrack}>
            <span className={t.barFill} style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className={t.barValue}>
            {r.value}
            {r.extra && <span className={t.muted}> · {r.extra}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function BusinessPanel() {
  const [period, setPeriod] = useState('30d');
  const [asTable, setAsTable] = useState(false);
  const { data, isLoading, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: qk.adminAnalytics(period),
    queryFn: () => adminSiteApi.analytics(period),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const many = data?.revenue.series.length > 31;

  return (
    <Card className={s.panel} aria-busy={isPlaceholderData || undefined}>
      <CardHeader
        title="The business"
        description={`${ANALYTICS_PERIOD_LABELS[period]}, Kano time. Money counts when it’s received.`}
        action={
          <div className={t.range} role="group" aria-label="Period">
            {ANALYTICS_PERIODS.values.map((p) => (
              <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}>
                {SHORT[p]}
              </button>
            ))}
          </div>
        }
      />
      {isError ? (
        <EmptyState compact title="Couldn't load the numbers" action={<Button size="sm" onClick={() => refetch()}>Try again</Button>} />
      ) : isLoading ? (
        <div className={t.loading}>
          <Skeleton height={72} />
          <Skeleton height={240} />
        </div>
      ) : (
        <div className={s.body} data-stale={isPlaceholderData || undefined}>
          <div className={s.hero}>
            <div className={s.heroMain}>
              <span className={t.statLabel}>Money in</span>
              <span className={s.heroValue}>{formatNaira(data.revenue.total)}</span>
              <Change now={data.revenue.total} before={data.revenue.previous} period={period} />
            </div>
            <div className={s.heroStats}>
              <div className={t.stat}>
                <span className={t.statLabel}>Orders</span>
                <span className={t.statValue}>{data.orders.count}</span>
                <Change now={data.orders.count} before={data.orders.previous} period={period} />
              </div>
              <div className={t.stat}>
                <span className={t.statLabel}>Average order</span>
                <span className={t.statValue}>{data.orders.count ? formatNaira(data.orders.average) : '–'}</span>
                <span className={t.statSub}>{formatNaira(data.orders.value)} ordered</span>
              </div>
              <div className={t.stat}>
                <span className={t.statLabel}>Enrolments</span>
                <span className={t.statValue}>{data.academy.enrolments}</span>
                <Change now={data.academy.enrolments} before={data.academy.previous} period={period} />
              </div>
              <div className={t.stat}>
                <span className={t.statLabel}>New customers</span>
                <span className={t.statValue}>{data.customers.new}</span>
                <span className={t.statSub}>Accounts opened</span>
              </div>
            </div>
          </div>

          <div className={t.chartHead}>
            <ul className={`${t.legend} ${s.legend}`} aria-label="Legend">
              {SOURCES.map((src) => (
                <li key={src.key}>
                  <span className={t.key} style={{ background: src.color }} /> {src.label} <strong>{formatNaira(data.revenue.bySource[src.key])}</strong>
                </li>
              ))}
            </ul>
            <button type="button" className={t.tableToggle} onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
              {asTable ? 'Show chart' : 'Show as table'}
            </button>
          </div>

          {asTable ? (
            <div className={t.tableWrap}>
              <table className={t.table}>
                <caption className="visually-hidden">Money in, by {period === '12m' ? 'month' : period === '90d' ? 'week' : 'day'}</caption>
                <thead>
                  <tr>
                    <th scope="col">{period === '12m' ? 'Month' : period === '90d' ? 'Week' : 'Day'}</th>
                    {SOURCES.map((src) => (
                      <th key={src.key} scope="col">
                        {src.label}
                      </th>
                    ))}
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.revenue.series].reverse().map((r) => (
                    <tr key={r.key}>
                      <th scope="row">{span(r, period)}</th>
                      {SOURCES.map((src) => (
                        <td key={src.key}>{formatNaira(r[src.key])}</td>
                      ))}
                      <td>{formatNaira(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              className={t.chart}
              role="img"
              aria-label={`Money in, ${ANALYTICS_PERIOD_LABELS[period].toLowerCase()}: ${formatNaira(data.revenue.total)} in all. ${SOURCES.map((src) => `${src.label} ${formatNaira(data.revenue.bySource[src.key])}`).join(', ')}.`}
            >
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.revenue.series} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap={many ? 1 : '18%'}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                  <YAxis tickFormatter={compactNaira} tickLine={false} axisLine={false} width={52} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                  <Tooltip content={<MoneyTooltip period={period} />} cursor={{ fill: 'var(--color-bg-alt)' }} />
                  {SOURCES.map((src, i) => (
                    <Bar
                      key={src.key}
                      dataKey={src.key}
                      name={src.label}
                      stackId="money"
                      fill={src.color}
                      stroke="var(--color-surface)"
                      strokeWidth={many ? 0 : 2}
                      radius={i === SOURCES.length - 1 ? [4, 4, 0, 0] : 0}
                      isAnimationActive={false}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className={s.lists}>
            <section>
              <h3 className={t.listTitle}>Open orders by stage</h3>
              <p className={s.listNote}>Right now, whatever the period.</p>
              <BarList
                empty="No open orders."
                rows={data.orders.openByStage.map((r) => ({ key: r.status, label: ORDER_STATUS_LABELS[r.status], value: r.count, to: `/admin/orders?view=table&status=${r.status}` }))}
              />
            </section>
            <section>
              <h3 className={t.listTitle}>Best-selling styles</h3>
              <p className={s.listNote}>Pieces ordered in the period.</p>
              <BarList empty="No orders in this period yet." rows={data.orders.topStyles.map((r) => ({ key: r.name, label: r.name, value: r.qty, extra: formatNaira(r.value) }))} />
            </section>
            <section>
              <h3 className={t.listTitle}>Applicants by stage</h3>
              <p className={s.listNote}>{data.careers.applications} applied in the period.</p>
              <BarList
                empty="No applications in this period."
                rows={data.careers.pipeline.map((r) => ({ key: r.status, label: APPLICATION_STATUS_LABELS[r.status], value: r.count, to: '/admin/applicants' }))}
              />
            </section>
          </div>
        </div>
      )}
    </Card>
  );
}
