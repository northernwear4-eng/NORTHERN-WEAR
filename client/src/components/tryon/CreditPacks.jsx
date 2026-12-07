/**
 * Try-on packs: extra try-ons for after the free daily ones run out.
 * Credits are only ever added by the verified payment webhook; this file just
 * starts the payment and, back on /account/try-ons, waits for them to land.
 */
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Loader2, Lock } from 'lucide-react';
import { checkoutApi, creditsApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { useTryOn } from '@/stores/tryOnStore';
import { usePayment } from '@/components/commerce/usePayment';
import { Button } from '@/components/ui/Button';
import s from './CreditPacks.module.scss';

export function useCreditPacks() {
  const { user } = useAuth();
  return useQuery({ queryKey: [...qk.creditPacks, user?.id || 'guest'], queryFn: creditsApi.packs, staleTime: 60_000 });
}

/** Pick a pack, pay. Shown in the studio when the day's try-ons are used, and on My try-ons. */
export function CreditPacks({ onPaid }) {
  const { data } = useCreditPacks();
  const packs = data?.packs || [];
  // The middle pack is usually the sensible one; start there.
  const [choice, setChoice] = useState(null);
  const picked = choice || packs[Math.floor((packs.length - 1) / 2)]?.id;
  const { pay, sheet } = usePayment({ returnPath: '/account/try-ons', onPaid: () => (useTryOn.getState().close(), onPaid?.()) });

  const buy = useMutation({
    mutationFn: () => creditsApi.buy(picked),
    onSuccess: (init) => pay(init),
    onError: (err) => toast.error('We couldn’t start the payment', { description: err.message }),
  });

  if (!data?.enabled || !packs.length) return null;
  const cheapestEach = Math.max(...packs.map((p) => p.each));

  return (
    <div className={s.packs}>
      <div className={s.options} role="radiogroup" aria-label="Try-on packs">
        {packs.map((p) => {
          const saving = cheapestEach > p.each ? Math.round((1 - p.each / cheapestEach) * 100) : 0;
          return (
            <button key={p.id} type="button" role="radio" aria-checked={picked === p.id} className={s.option} onClick={() => setChoice(p.id)}>
              <span className={s.tick} aria-hidden="true">
                {picked === p.id && <Check size={14} />}
              </span>
              <span className={s.credits}>
                {p.credits} try-ons
                {saving > 0 && <span className={s.saving}>Save {saving}%</span>}
              </span>
              <span className={s.price}>
                {formatNaira(p.price)}
                <small>{formatNaira(p.each)} each</small>
              </span>
            </button>
          );
        })}
      </div>
      <Button fullWidth iconLeft={<Lock size={15} />} loading={buy.isPending} disabled={!picked} onClick={() => buy.mutate()}>
        Pay {formatNaira(packs.find((p) => p.id === picked)?.price || 0)}
      </Button>
      <p className={s.small}>Bought try-ons never expire. We use your free daily ones first.</p>
      {sheet}
    </div>
  );
}

const WAIT_MS = 60_000;

/**
 * Back from paying: watch the payment until the webhook has added the credits,
 * then say so and refresh everything that shows a count.
 */
export function CreditsArrival() {
  const [params, setParams] = useSearchParams();
  const ref = params.get('ref');
  const qc = useQueryClient();
  const started = useRef(Date.now());
  const announced = useRef(false);

  const { data } = useQuery({
    queryKey: qk.payment(ref),
    queryFn: () => checkoutApi.payment(ref),
    enabled: !!ref,
    refetchInterval: (q) => {
      const p = q.state.data;
      if (p?.credits || ['failed', 'abandoned', 'refunded'].includes(p?.status)) return false;
      return Date.now() - started.current > WAIT_MS ? 10_000 : 1500;
    },
  });

  useEffect(() => {
    if (!data || announced.current) return;
    const clear = () => {
      const next = new URLSearchParams(params);
      next.delete('ref');
      setParams(next, { replace: true });
    };
    if (data.credits) {
      announced.current = true;
      qc.invalidateQueries({ queryKey: qk.tryOnQuota });
      qc.invalidateQueries({ queryKey: qk.creditPacks });
      toast.success(`${data.credits.added} try-ons added`, { description: 'They’re ready whenever you are.' });
      clear();
    } else if (['failed', 'abandoned'].includes(data.status)) {
      announced.current = true;
      toast.error('That payment didn’t go through', { description: 'Nothing was charged.' });
      clear();
    }
  }, [data, params, setParams, qc]);

  if (!ref || announced.current) return null;
  return (
    <p className={s.waiting} role="status">
      <Loader2 size={16} className={s.spin} aria-hidden="true" /> Confirming your payment with the bank… your try-ons appear here in a moment.
    </p>
  );
}
