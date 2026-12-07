import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Sparkles } from 'lucide-react';
import { adminCatalogueApi, qk } from '@/lib/endpoints';
import { Card, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import s from './TryOnStatsPanel.module.scss';

const RANGES = [7, 30, 90];
const FAILURE_LABELS = { NO_PERSON: 'No full body in photo', BAD_IMAGE: 'Unreadable photo', MODERATION: 'Photo not allowed', TIMEOUT: 'Took too long', PROVIDER_UNAVAILABLE: 'Provider unavailable', FAILED: 'Other error' };
const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
const pct = (v) => (v == null ? '–' : `${v}%`);

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className={s.tooltip}>
      <p className={s.tooltipDate}>{day(label)}</p>
      <p>
        <span className={s.key} style={{ background: 'var(--chart-1)' }} /> Ready <strong>{row.succeeded}</strong>
      </p>
      <p>
        <span className={s.key} style={{ background: 'var(--chart-2)' }} /> Failed <strong>{row.failed}</strong>
      </p>
      {row.total > row.succeeded + row.failed && <p className={s.muted}>{row.total - row.succeeded - row.failed} in progress</p>}
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div className={s.stat}>
      <span className={s.statLabel}>{label}</span>
      <span className={s.statValue}>{value}</span>
      {sub && <span className={s.statSub}>{sub}</span>}
    </div>
  );
}

/** Try-on analytics: volume per day, success rate, speed, satisfaction and conversion. */
export default function TryOnStatsPanel() {
  const [days, setDays] = useState(30);
  const [asTable, setAsTable] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: qk.adminTryOnStats(days), queryFn: () => adminCatalogueApi.tryOnStats(days), staleTime: 60_000 });
  const maxTries = Math.max(1, ...(data?.topStyles || []).map((t) => t.tries));

  return (
    <Card className={s.panel}>
      <CardHeader
        title="AI try-on"
        description="How customers are using the studio."
        action={
          <div className={s.range} role="group" aria-label="Date range">
            {RANGES.map((d) => (
              <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>
                {d} days
              </button>
            ))}
          </div>
        }
      />
      {isError ? (
        <EmptyState compact title="Couldn't load try-on numbers" action={<Button size="sm" onClick={() => refetch()}>Try again</Button>} />
      ) : isLoading ? (
        <div className={s.loading}>
          <Skeleton height={64} />
          <Skeleton height={220} />
        </div>
      ) : data.total === 0 ? (
        <EmptyState compact icon={<Sparkles />} title={`No try-ons in the last ${days} days`} description="They'll show here as soon as customers use the studio." />
      ) : (
        <>
          <div className={s.stats}>
            <Stat label="Try-ons" value={data.total.toLocaleString()} sub={`${data.guests} by guests`} />
            <Stat label="Success rate" value={pct(data.successRate)} sub={`${data.failed} failed`} />
            <Stat label="Average time" value={data.avgSeconds != null ? `${data.avgSeconds}s` : '–'} sub="Photo to result" />
            <Stat label="Thumbs up" value={pct(data.thumbsUpRate)} sub={`${data.rated} rated`} />
            <Stat label="Try-on → bag" value={pct(data.cartRate)} sub={`→ order ${pct(data.orderRate)}`} />
          </div>

          <div className={s.chartHead}>
            <ul className={s.legend} aria-label="Legend">
              <li>
                <span className={s.key} style={{ background: 'var(--chart-1)' }} /> Ready
              </li>
              <li>
                <span className={s.key} style={{ background: 'var(--chart-2)' }} /> Failed
              </li>
            </ul>
            <button type="button" className={s.tableToggle} onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
              {asTable ? 'Show chart' : 'Show as table'}
            </button>
          </div>

          {asTable ? (
            <div className={s.tableWrap}>
              <table className={s.table}>
                <caption className="visually-hidden">Try-ons per day</caption>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    <th scope="col">Ready</th>
                    <th scope="col">Failed</th>
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.series].reverse().map((r) => (
                    <tr key={r.date}>
                      <th scope="row">{day(r.date)}</th>
                      <td>{r.succeeded}</td>
                      <td>{r.failed}</td>
                      <td>{r.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={s.chart} role="img" aria-label={`Try-ons per day over the last ${days} days: ${data.total} in total, ${data.succeeded} ready and ${data.failed} failed.`}>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.series} margin={{ top: 4, right: 4, bottom: 0, left: -18 }} barCategoryGap={days > 30 ? 1 : 3}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="date" tickFormatter={day} tickLine={false} axisLine={false} minTickGap={28} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-bg-alt)' }} />
                  <Bar dataKey="succeeded" stackId="t" fill="var(--chart-1)" stroke="var(--color-surface)" strokeWidth={1} isAnimationActive={false} />
                  <Bar dataKey="failed" stackId="t" fill="var(--chart-2)" stroke="var(--color-surface)" strokeWidth={1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className={s.lists}>
            <section>
              <h3 className={s.listTitle}>Most tried styles</h3>
              <ul className={s.bars}>
                {data.topStyles.map((t) => (
                  <li key={t.id}>
                    <span className={s.barName}>{t.name}</span>
                    <span className={s.barTrack}>
                      <span className={s.barFill} style={{ width: `${(t.tries / maxTries) * 100}%` }} />
                    </span>
                    <span className={s.barValue}>
                      {t.tries}
                      <span className={s.muted}> · {t.carted} to bag</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            {data.failures.length > 0 && (
              <section>
                <h3 className={s.listTitle}>Why try-ons failed</h3>
                <ul className={s.failures}>
                  {data.failures.map((f) => (
                    <li key={f.code}>
                      <span>{FAILURE_LABELS[f.code] || f.code}</span>
                      <strong>{f.count}</strong>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
