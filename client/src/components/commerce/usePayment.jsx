import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, FlaskConical, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { checkoutApi } from '@/lib/endpoints';
import { openPaystack } from '@/lib/paystack';
import { formatNaira } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import s from './MockPay.module.scss';

/**
 * Hands a started payment to the provider, then sends the customer to the
 * confirmation page, which waits for the server's verified webhook.
 *   const { pay, sheet } = usePayment({ returnPath: '/academy/enrolled' });
 *   await pay(init)   // init from checkoutApi.start / ordersApi.payBalance
 *   {sheet}           // render once (the test-payment sheet in development)
 */
export function usePayment({ onPaid, returnPath = '/checkout/complete' } = {}) {
  const navigate = useNavigate();
  const [mock, setMock] = useState(null);
  const [busy, setBusy] = useState(null);

  const done = (ref) => {
    onPaid?.(ref);
    navigate(`${returnPath}?ref=${encodeURIComponent(ref)}`);
  };

  async function pay(init) {
    if (init.provider === 'mock') return setMock(init);
    const result = await openPaystack({ accessCode: init.accessCode });
    if (result === 'paid') return done(init.ref);
    checkoutApi.cancel(init.ref).catch(() => {});
    toast('Payment window closed', { description: 'Nothing was charged. You can pay whenever you’re ready.' });
  }

  async function mockAnswer(outcome) {
    setBusy(outcome);
    try {
      const p = await checkoutApi.mock(mock.ref, outcome);
      if (p.status === 'success') {
        setMock(null);
        done(mock.ref);
      } else {
        toast.error('The test card was declined', { description: 'No money moved. Try again with “Pay”.' });
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  }

  const sheet = (
    <Modal
      open={!!mock}
      onClose={() => {
        if (mock) checkoutApi.cancel(mock.ref).catch(() => {});
        setMock(null);
      }}
      title="Test payment"
      size="sm"
      footer={
        <div className={s.actions}>
          <Button variant="ghost" onClick={() => mockAnswer('failed')} loading={busy === 'failed'} disabled={!!busy}>
            Decline
          </Button>
          <Button iconLeft={<Lock size={15} />} onClick={() => mockAnswer('success')} loading={busy === 'success'} disabled={!!busy}>
            Pay {mock ? formatNaira(mock.amount) : ''}
          </Button>
        </div>
      }
    >
      {mock && (
        <div className={s.body}>
          <p className={s.notice}>
            <FlaskConical size={16} aria-hidden="true" /> Development mode: no money moves. Paystack opens here once its keys are set.
          </p>
          <div className={s.card} aria-hidden="true">
            <CreditCard size={22} />
            <span className={s.number}>4084 0840 8408 4081</span>
            <span className={s.exp}>12/30 · 408</span>
          </div>
          <dl className={s.rows}>
            <div>
              <dt>Amount</dt>
              <dd>{formatNaira(mock.amount)}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{mock.email}</dd>
            </div>
            <div>
              <dt>Reference</dt>
              <dd className={s.ref}>{mock.ref}</dd>
            </div>
          </dl>
          <p className={s.small}>“Pay” sends a signed test event through the same webhook Paystack uses, so the order is created exactly as it will be in production.</p>
        </div>
      )}
    </Modal>
  );

  return { pay, sheet };
}
