import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, m as motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { tryOnApi, qk } from '@/lib/endpoints';
import { useAuth } from '@/hooks/useAuth';
import { useTryOn } from '@/stores/tryOnStore';
import { Stepper } from '@/components/ui/Stepper';
import { PhotoStep } from './PhotoStep';
import { GarmentStep } from './GarmentStep';
import { GeneratingView } from './GeneratingView';
import { ResultView } from './ResultView';
import { FailedView, QuotaView } from './ProblemView';
import s from './studio.module.scss';

const STEPS = [
  { id: 'photo', label: 'Photo' },
  { id: 'garment', label: 'Garment' },
  { id: 'look', label: 'Your look' },
];

/** Which screen to show, from the store's state. */
function useView() {
  const step = useTryOn((st) => st.step);
  const job = useTryOn((st) => st.job);
  const photo = useTryOn((st) => st.photo);
  const problem = useTryOn((st) => st.problem);
  if (problem?.code === 'QUOTA') return 'quota';
  if (job) {
    if (job.status === 'succeeded' && job.resultImageUrl) return 'result';
    if (job.status === 'failed' || job.purged || job.status === 'expired') return 'failed';
    return 'generating';
  }
  if (!photo) return 'photo';
  return step === 'garment' ? 'garment' : 'photo';
}

function QuotaLine() {
  const { user } = useAuth();
  const { data } = useQuery({ queryKey: [...qk.tryOnQuota, user?.id || 'guest'], queryFn: tryOnApi.quota, staleTime: 30_000 });
  if (!data) return null;
  const left = data.remaining;
  return (
    <p className={s.quota} aria-live="polite">
      {left > 0 ? `${left} try-on${left === 1 ? '' : 's'} left${data.credits ? '' : ' today'}` : 'No try-ons left today'}
      {left > 0 && data.credits > 0 && <> · {data.credits} bought</>}
    </p>
  );
}

export default function TryOnStudio({ variant = 'page', onClose }) {
  const view = useView();
  const setStep = useTryOn((st) => st.setStep);
  const job = useTryOn((st) => st.job);
  const photo = useTryOn((st) => st.photo);
  const current = { photo: 0, garment: 1, generating: 2, result: 2, failed: 2, quota: 1 }[view];

  // Seeing the result counts as "seen".
  useEffect(() => {
    if (view === 'result') useTryOn.setState({ readyUnseen: false });
  }, [view]);

  // A purged/expired job (deleted elsewhere): drop it and start fresh.
  useEffect(() => {
    if (job?.purged) useTryOn.getState().newLook(photo ? 'garment' : 'photo');
  }, [job?.purged, photo]);

  return (
    <div className={s.studio} data-variant={variant}>
      <div className={s.studioTop}>
        <p className={s.brand}>
          <Sparkles size={14} aria-hidden="true" /> Try-On Studio
        </p>
        <QuotaLine />
      </div>
      <Stepper
        steps={STEPS}
        current={current}
        onStepClick={(i) => {
          if (view === 'generating') return;
          if (i === 0) useTryOn.getState().newLook('photo');
          if (i === 1 && photo) useTryOn.getState().newLook('garment');
        }}
        className={s.stepper}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={view}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {view === 'photo' && <PhotoStep onNext={() => setStep('garment')} />}
          {view === 'garment' && <GarmentStep onBack={() => setStep('photo')} />}
          {view === 'generating' && <GeneratingView variant={variant} onClose={onClose} />}
          {view === 'result' && <ResultView variant={variant} onClose={onClose} />}
          {view === 'failed' && <FailedView />}
          {view === 'quota' && <QuotaView />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
