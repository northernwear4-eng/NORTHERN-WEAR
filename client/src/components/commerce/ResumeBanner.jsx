import { History } from 'lucide-react';
import { m as motion } from 'framer-motion';
import { formatDate } from '@/lib/format';
import { Button } from '@/components/ui/Button';
import s from './ResumeBanner.module.scss';

const when = (at) => {
  if (!at) return '';
  const mins = Math.round((Date.now() - at) / 60000);
  if (mins < 2) return 'a moment ago';
  if (mins < 60) return `${mins} minutes ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} hour${mins < 120 ? '' : 's'} ago`;
  return formatDate(at, { day: 'numeric', month: 'short' });
};

/** "Resume where you left off": shown when an autosaved draft exists. */
export function ResumeBanner({ savedAt, children, onResume, onDiscard, resumeLabel = 'Resume', discardLabel = 'Start fresh' }) {
  return (
    <motion.div className={s.banner} role="status" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
      <History size={18} aria-hidden="true" className={s.icon} />
      <p className={s.text}>
        {children || 'You were part-way through this'}
        {savedAt ? <span className={s.when}> · saved {when(savedAt)}</span> : null}
      </p>
      <div className={s.actions}>
        <Button size="sm" onClick={onResume}>
          {resumeLabel}
        </Button>
        <Button size="sm" variant="ghost" onClick={onDiscard}>
          {discardLabel}
        </Button>
      </div>
    </motion.div>
  );
}
