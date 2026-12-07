import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Camera, RotateCcw, ShieldAlert, UserPlus } from 'lucide-react';
import { tryOnApi, qk } from '@/lib/endpoints';
import { useAuth } from '@/hooks/useAuth';
import { useAuthModal } from '@/stores/authModalStore';
import { useTryOn } from '@/stores/tryOnStore';
import { Button } from '@/components/ui/Button';
import { PhotoGuide } from './PhotoGuide';
import { CreditPacks, useCreditPacks } from './CreditPacks';
import { useStartTryOn } from './useStartTryOn';
import s from './studio.module.scss';

const time = (d) => new Date(d).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' });

/** Quota reached: explain, show when it resets, offer a way forward. */
export function QuotaView() {
  const { user } = useAuth();
  const openAuth = useAuthModal((st) => st.open);
  const setProblem = useTryOn((st) => st.setProblem);
  const queryClient = useQueryClient();
  const { data: quota } = useQuery({ queryKey: [...qk.tryOnQuota, user?.id || 'guest'], queryFn: tryOnApi.quota });
  const { data: packs } = useCreditPacks();
  const onSale = packs?.enabled && packs.packs.length > 0;

  return (
    <div className={s.problem}>
      <span className={s.problemIcon}>
        <CalendarClock size={22} aria-hidden="true" />
      </span>
      <h3 className={s.stepTitle}>That's today's try-ons</h3>
      <p className={s.stepLead}>
        {user
          ? `You've used all ${quota?.limit ?? 10} of today's try-ons.`
          : `Guests get ${quota?.limit ?? 2} free try-ons a day, and you've used them.`}{' '}
        {quota?.resetsAt && <>More arrive at {time(quota.resetsAt)}.</>}
      </p>
      {user && onSale && (
        <>
          <p className={s.stepLead}>Can’t wait? Add a pack of try-ons.</p>
          <CreditPacks />
        </>
      )}
      {user ? (
        <div className={s.problemActions}>
          <Button to="/book" variant="secondary" iconLeft={<CalendarClock size={16} />}>
            Book a fitting instead
          </Button>
          <Button variant="ghost" onClick={() => setProblem(null)}>
            Back to my looks
          </Button>
        </div>
      ) : (
        <div className={s.problemActions}>
          <Button
            iconLeft={<UserPlus size={16} />}
            onClick={() =>
              openAuth({
                view: 'register',
                reason: `Create a free account for ${quota?.accountLimit ?? 10} try-ons a day${onSale ? ', and the option to buy more' : ''}. Your looks so far come with you.`,
                onSuccess: () => {
                  setProblem(null);
                  queryClient.invalidateQueries({ queryKey: qk.tryOnQuota });
                },
              })
            }
          >
            Create a free account
          </Button>
          <Button variant="ghost" onClick={() => setProblem(null)}>
            Not now
          </Button>
        </div>
      )}
    </div>
  );
}

/** A finished-but-failed job. Each cause gets its own next step. */
export function FailedView() {
  const job = useTryOn((st) => st.job);
  const newLook = useTryOn((st) => st.newLook);
  const setPhoto = useTryOn((st) => st.setPhoto);
  const start = useStartTryOn();
  const code = job?.error?.code;
  const photoProblem = code === 'NO_PERSON' || code === 'BAD_IMAGE' || code === 'MODERATION';

  const newPhoto = () => {
    setPhoto(null);
    newLook('photo');
  };

  return (
    <div className={s.problem}>
      <span className={s.problemIcon}>{photoProblem ? <Camera size={22} aria-hidden="true" /> : <ShieldAlert size={22} aria-hidden="true" />}</span>
      <h3 className={s.stepTitle}>{code === 'NO_PERSON' ? "We couldn't see you clearly" : code === 'MODERATION' ? 'Please try a different photo' : "That one didn't work"}</h3>
      <p className={s.stepLead}>{job?.error?.message}</p>
      {code === 'NO_PERSON' && <PhotoGuide compact />}
      <div className={s.problemActions}>
        {photoProblem ? (
          <Button iconLeft={<Camera size={16} />} onClick={newPhoto}>
            Choose another photo
          </Button>
        ) : (
          <Button iconLeft={<RotateCcw size={16} />} loading={start.isPending} onClick={() => start.mutate({ styleId: job.style.id, fabricId: job.fabric?.id, selections: job.selections })}>
            Try again
          </Button>
        )}
        <Button variant="ghost" onClick={() => newLook('garment')}>
          Pick another style
        </Button>
      </div>
      {!photoProblem && <p className={s.mutedSmall}>Failed try-ons never count towards your daily allowance.</p>}
    </div>
  );
}
