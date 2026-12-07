import { useEffect, useState } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import { BellRing } from 'lucide-react';
import { assetUrl } from '@/lib/api';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { useTryOn } from '@/stores/tryOnStore';
import { Button } from '@/components/ui/Button';
import s from './studio.module.scss';

const LINES = ['Studying your pose…', 'Laying out the fabric…', 'Checking the drape…', 'Pressing the seams…', 'Adding the finishing touches…'];
const TYPICAL_SECONDS = 12;

export function GeneratingView({ variant, onClose }) {
  const job = useTryOn((st) => st.job);
  const photo = useTryOn((st) => st.photo);
  const slow = useTryOn((st) => st.slow);
  const reduced = usePrefersReducedMotion();
  const [line, setLine] = useState(0);
  const [elapsed, setElapsed] = useState(() => (job?.createdAt ? Math.max(0, (Date.now() - new Date(job.createdAt)) / 1000) : 0));

  useEffect(() => {
    const t = setInterval(() => setLine((l) => (l + 1) % LINES.length), 2600);
    const e = setInterval(() => setElapsed((x) => x + 1), 1000);
    return () => {
      clearInterval(t);
      clearInterval(e);
    };
  }, []);

  const src = assetUrl(job?.personImageUrl || photo?.url);
  const remaining = Math.max(0, Math.round(TYPICAL_SECONDS - elapsed));
  // Eases towards 92% and waits there: honest, never "done" before it is.
  const pct = Math.min(92, Math.round(100 * (1 - Math.exp(-elapsed / (TYPICAL_SECONDS * 0.6)))));

  return (
    <div className={s.step} aria-live="polite">
      <div className={s.scanFrame} style={{ aspectRatio: photo?.width && photo?.height ? `${photo.width}/${photo.height}` : '3/4' }}>
        {src && <img src={src} alt="" />}
        {!reduced && <span className={s.scanLine} aria-hidden="true" />}
        <span className={s.scanShimmer} aria-hidden="true" />
        <div className={s.scanCaption}>
          <AnimatePresence mode="wait">
            <motion.span key={line} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
              {LINES[line]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      <div className={s.genMeta}>
        <div className={s.bar} role="progressbar" aria-label="Creating your look" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className={s.muted}>
          {slow
            ? "This is taking longer than usual. We'll let you know the moment it's ready."
            : remaining > 0
              ? `Dressing you in the ${job?.style?.name || 'garment'} · about ${remaining} second${remaining === 1 ? '' : 's'}`
              : 'Almost there…'}
        </p>
      </div>

      <div className={s.actionsCenter}>
        {variant === 'sheet' ? (
          <Button variant="secondary" iconLeft={<BellRing size={16} />} onClick={onClose}>
            Keep browsing, I'll be notified
          </Button>
        ) : (
          <p className={s.mutedSmall}>
            <BellRing size={13} aria-hidden="true" /> You can leave this page. We'll tell you when it's ready.
          </p>
        )}
      </div>
    </div>
  );
}
