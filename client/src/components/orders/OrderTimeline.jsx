import { useState } from 'react';
import clsx from 'clsx';
import {
  Check,
  CircleDashed,
  ClipboardCheck,
  Hourglass,
  Package,
  PackageCheck,
  Ruler,
  Scissors,
  Shirt,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MARKET_ORDER_STAGES,
  ORDER_STAGES,
  statusDescription,
  statusLabel,
} from '@northwear/shared/constants';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import s from './orders.module.scss';

export const STAGE_ICONS = {
  awaiting_measurements: Ruler,
  received: Package,
  confirmed: ClipboardCheck,
  cutting: Scissors,
  sewing: Shirt,
  fitting: Sparkles,
  finishing: Hourglass,
  ready: PackageCheck,
  delivered: Check,
  cancelled: X,
};

const TONES = {
  awaiting_measurements: 'gold',
  ready: 'success',
  delivered: 'neutral',
  cancelled: 'outline',
};
/** `kind` ('tailored', 'market' or 'mixed') words the status for the order: "Packed and ready" for Market goods. */
export function StatusBadge({ status, kind, size = 'sm' }) {
  return (
    <Badge tone={TONES[status] || 'accent'} size={size}>
      {statusLabel(status, kind)}
    </Badge>
  );
}

/** The stages this order's customer sees: Market-only orders skip the workshop. */
const stagesFor = (kind) => (kind === 'market' ? MARKET_ORDER_STAGES : ORDER_STAGES);

/** Thin progress bar across the production stages. */
export function StageProgress({ status, kind, className }) {
  const stages = stagesFor(kind);
  const pos = stages.indexOf(status);
  // A status outside the short journey (a Market order moved to "confirmed") counts as the stage before it.
  const before =
    stages.filter((st) => ORDER_STAGES.indexOf(st) < ORDER_STAGES.indexOf(status)).length - 1;
  const i = status === 'awaiting_measurements' ? 0 : pos >= 0 ? pos : Math.max(0, before);
  const pct =
    status === 'cancelled'
      ? 0
      : Math.max(4, ((i + (status === 'delivered' ? 1 : 0.5)) / stages.length) * 100);
  return (
    <div
      className={clsx(s.progress, className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={stages.length}
      aria-valuenow={i + 1}
      aria-label={`Stage ${i + 1} of ${stages.length}: ${statusLabel(status, kind)}`}
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

const time = (d) =>
  new Intl.DateTimeFormat('en-NG', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(d));

/**
 * Vertical timeline: every stage the order has passed (with date, note and
 * fitting photos) and the stages still to come, dimmed.
 */
export function OrderTimeline({ order }) {
  const [photo, setPhoto] = useState(null);
  const reachedAt = {};
  for (const t of order.timeline) if (!reachedAt[t.status]) reachedAt[t.status] = t.at;
  const notes = order.timeline.filter((t) => t.note || t.photos?.length);
  const currentIdx = ORDER_STAGES.indexOf(order.status);
  const journey =
    order.kind === 'market'
      ? ORDER_STAGES.filter(
          (st) => MARKET_ORDER_STAGES.includes(st) || reachedAt[st] || st === order.status
        )
      : ORDER_STAGES;
  const stages =
    order.status === 'cancelled'
      ? [...new Set(order.timeline.map((t) => t.status))]
      : [
          ...(order.status === 'awaiting_measurements' || reachedAt.awaiting_measurements
            ? ['awaiting_measurements']
            : []),
          ...journey,
        ];

  return (
    <>
      <ol className={s.timeline}>
        {stages.map((stage) => {
          const Icon = STAGE_ICONS[stage] || CircleDashed;
          const idx = ORDER_STAGES.indexOf(stage);
          const isCurrent = stage === order.status;
          const done = !isCurrent && (reachedAt[stage] || (idx >= 0 && currentIdx > idx));
          const entries = notes.filter((n) => n.status === stage);
          return (
            <li
              key={stage}
              className={clsx(s.step, isCurrent && s.current, done && s.done)}
              aria-current={isCurrent ? 'step' : undefined}
            >
              <span className={s.icon} aria-hidden="true">
                <Icon size={16} />
              </span>
              <div className={s.stepBody}>
                <p className={s.stepTitle}>
                  {statusLabel(stage, order.kind)}
                  {reachedAt[stage] && (
                    <time dateTime={reachedAt[stage]}>
                      {formatDate(reachedAt[stage], { day: 'numeric', month: 'short' })}
                    </time>
                  )}
                </p>
                {isCurrent && <p className={s.stepDesc}>{statusDescription(stage, order.kind)}</p>}
                {entries.map((n, k) => (
                  <div key={k} className={s.note}>
                    {n.note && <p>{n.note}</p>}
                    {n.photos?.length > 0 && (
                      <div className={s.photos}>
                        {n.photos.map((p) => (
                          <button
                            key={p}
                            type="button"
                            className={s.photo}
                            onClick={() => setPhoto(p)}
                            aria-label="View fitting photo larger"
                          >
                            <img src={p} alt="" loading="lazy" />
                          </button>
                        ))}
                      </div>
                    )}
                    <span className={s.noteTime}>
                      {time(n.at)}
                      {n.by ? ` · ${n.by}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
      <Modal
        open={!!photo}
        onClose={() => setPhoto(null)}
        title="Fitting photo"
        hideTitle
        size="lg"
      >
        {photo && <img src={photo} alt="Fitting photo from your tailor" className={s.photoLarge} />}
      </Modal>
    </>
  );
}
