import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, m as motion } from 'framer-motion';
import { toast } from 'sonner';
import { Check, Loader2, Sparkles, X } from 'lucide-react';
import { useTryOn, isRunning } from '@/stores/tryOnStore';
import { useTryOnJob } from '@/hooks/useTryOnJob';
import s from './TryOnWatcher.module.scss';

/**
 * Always mounted. Keeps following the current try-on even when the studio is
 * closed, and shows a small pill: "Creating your look…" then "Your try-on is ready ✓".
 */
export function TryOnWatcher() {
  const jobId = useTryOn((st) => st.jobId);
  const streamToken = useTryOn((st) => st.streamToken);
  const job = useTryOn((st) => st.job);
  const isOpen = useTryOn((st) => st.isOpen);
  const readyUnseen = useTryOn((st) => st.readyUnseen);
  const updateJob = useTryOn((st) => st.updateJob);
  const markSlow = useTryOn((st) => st.markSlow);
  const { pathname } = useLocation();
  const onStudioPage = pathname === '/try-on';
  const visible = useRef(false);
  visible.current = isOpen || onStudioPage;
  const lastStatus = useRef(job?.status);

  useTryOnJob(jobId, streamToken, { onUpdate: updateJob, onSlow: markSlow });

  useEffect(() => {
    const prev = lastStatus.current;
    lastStatus.current = job?.status;
    if (!job || prev === job.status || !prev) return;
    if (visible.current && !document.hidden) return; // they're looking at it
    if (job.status === 'succeeded') {
      toast.success('Your try-on is ready ✓', {
        description: job.style?.name ? `See yourself in the ${job.style.name}.` : undefined,
        action: { label: 'View', onClick: () => useTryOn.getState().openStudio() },
        duration: 8000,
      });
    } else if (job.status === 'failed') {
      toast.error("Your try-on didn't work this time", { action: { label: 'See why', onClick: () => useTryOn.getState().openStudio() } });
    }
  }, [job]);

  const showWorking = !isOpen && !onStudioPage && isRunning(job);
  const showReady = !isOpen && !onStudioPage && readyUnseen && job?.status === 'succeeded';

  return (
    <AnimatePresence>
      {(showWorking || showReady) && (
        <motion.div
          className={s.pill}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          role="status"
        >
          <button type="button" className={s.main} onClick={() => useTryOn.getState().openStudio()}>
            {showReady ? (
              <>
                <span className={s.iconReady}>
                  <Check size={14} strokeWidth={3} aria-hidden="true" />
                </span>
                Your try-on is ready
              </>
            ) : (
              <>
                <Loader2 size={16} className={s.spin} aria-hidden="true" />
                Creating your look…
              </>
            )}
            <Sparkles size={14} className={s.spark} aria-hidden="true" />
          </button>
          {showReady && (
            <button type="button" className={s.dismiss} aria-label="Dismiss" onClick={() => useTryOn.setState({ readyUnseen: false })}>
              <X size={14} />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
