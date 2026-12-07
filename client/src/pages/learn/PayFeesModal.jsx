import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Lock } from 'lucide-react';
import { learnApi } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { longDate } from '@/lib/academy';
import { whatsappLink } from '@/config/site';
import { usePayment } from '@/components/commerce/usePayment';
import { Button, Modal } from '@/components/ui';
import s from './workspace.module.scss';

/** Fees: the instalment schedule, and paying the next part (or everything left). */
export function PayFeesModal({ id, course, open, onClose }) {
  const { billing } = course;
  const { pay, sheet } = usePayment({ returnPath: '/academy/enrolled' });
  const [busy, setBusy] = useState(null);
  const unpaid = billing.instalments.filter((i) => !i.paidAt);

  const start = async (scope) => {
    setBusy(scope);
    try {
      const init = await learnApi.pay(id, scope);
      onClose();
      await pay(init);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Your fees"
        size="sm"
        footer={
          billing.balanceDue > 0 ? (
            <div className={s.payActions}>
              {unpaid.length > 1 && (
                <Button variant="ghost" onClick={() => start('all')} loading={busy === 'all'} disabled={!!busy}>
                  Pay all {formatNaira(billing.balanceDue)}
                </Button>
              )}
              <Button iconLeft={<Lock size={15} />} onClick={() => start('next')} loading={busy === 'next'} disabled={!!busy}>
                Pay {formatNaira(Math.min(unpaid[0]?.amount || billing.balanceDue, billing.balanceDue))}
              </Button>
            </div>
          ) : (
            <Button onClick={onClose}>Close</Button>
          )
        }
      >
        <ol className={s.feeList}>
          {billing.instalments.map((i) => (
            <li key={i.n} data-paid={!!i.paidAt || undefined} data-late={(!i.paidAt && new Date(i.dueDate) < new Date()) || undefined}>
              <span>
                {billing.instalments.length > 1 ? `Part ${i.n}` : 'Programme fee'}
                <small>{i.paidAt ? `Paid ${longDate(i.paidAt)}` : `Due ${longDate(i.dueDate)}`}</small>
              </span>
              <strong>
                {i.paidAt && <Check size={15} aria-hidden="true" />} {formatNaira(i.amount)}
              </strong>
            </li>
          ))}
        </ol>
        <p className={s.feeSummary}>
          Paid {formatNaira(billing.amountPaid)} of {formatNaira(billing.fee)}
          {billing.balanceDue > 0 ? ` · ${formatNaira(billing.balanceDue)} left` : ' · all paid, thank you'}
        </p>
        {billing.balanceDue > 0 && (
          <p className={s.muted}>
            Struggling this month?{' '}
            <a href={whatsappLink('Salam, I would like to talk about my academy fees.')} target="_blank" rel="noreferrer">
              Talk to us on WhatsApp
            </a>
            . We would rather find a way than lose you.
          </p>
        )}
      </Modal>
      {sheet}
    </>
  );
}
