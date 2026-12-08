import { useNavigate } from 'react-router-dom';
import { ShoppingBag, Truck } from 'lucide-react';
import { formatNaira } from '@/lib/format';
import { useCart, useCartDrawer, useRemoveCartItem, useUpdateCartItem } from '@/hooks/useCart';
import { useRequireAuth } from '@/hooks/useAuth';
import { preloadRoute } from '@/lib/routeRegistry';
import { Drawer } from '@/components/ui/Drawer';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { CartLine } from './CartLine';
import { isTailored } from '@northwear/shared/pricing';
import s from './commerce.module.scss';

/** The bag slides in when something is added. You stay on the page you were on. */
export function CartDrawer() {
  const { open, hide, highlight } = useCartDrawer();
  const { data: cart, isFetching } = useCart({ enabled: open });
  const update = useUpdateCartItem();
  const removal = useRemoveCartItem();
  const navigate = useNavigate();
  const requireAuth = useRequireAuth();
  const items = cart?.items || [];
  const blocked = items.some((i) => i.available === false);
  const tailored = items.some(isTailored);
  const free = cart?.deliveryRules?.freeOver;

  const checkout = () =>
    requireAuth(
      () => {
        hide();
        navigate('/checkout');
      },
      { reason: 'Sign in to check out. Your bag is saved and comes with you.' }
    );

  return (
    <Drawer
      open={open}
      onClose={hide}
      title={`Your bag${cart?.itemCount ? ` (${cart.itemCount})` : ''}`}
      width={460}
      footer={
        items.length > 0 && (
          <div className={s.drawerFoot}>
            <div className={s.subtotal}>
              <span>Subtotal</span>
              <strong aria-live="polite">{formatNaira(cart.subtotal)}</strong>
            </div>
            <p className={s.drawerNote}>
              {blocked
                ? 'Something in your bag needs a look before checkout.'
                : tailored
                  ? `Delivery and measurements are sorted at checkout. Tailoring can start with a ${cart.depositPct}% deposit.`
                  : 'Delivery is sorted at checkout. Market items are paid in full and packed within two days.'}
            </p>
            <Button
              fullWidth
              size="lg"
              onClick={checkout}
              disabled={blocked}
              onMouseEnter={() => preloadRoute('/checkout')}
            >
              Checkout
            </Button>
            <Button fullWidth variant="ghost" to="/cart" onClick={hide}>
              View bag
            </Button>
          </div>
        )
      }
    >
      {items.length === 0 ? (
        isFetching ? (
          <p className={s.drawerLoading}>Opening your bag…</p>
        ) : (
          <EmptyState
            compact
            icon={<ShoppingBag />}
            title="Your bag is empty"
            description="Choose a style to have made, or pick up something ready from the Market. It will wait here while you browse."
            action={
              <div className={s.emptyActions}>
                <Button to="/collections" onClick={hide}>
                  Browse styles
                </Button>
                <Button to="/market" variant="secondary" onClick={hide}>
                  Visit the Market
                </Button>
              </div>
            }
          />
        )
      ) : (
        <>
          {free > 0 && cart.subtotal < free && (
            <p className={s.freeBar}>
              <Truck size={15} aria-hidden="true" /> Free delivery anywhere in Nigeria on orders
              over {formatNaira(free)}.
            </p>
          )}
          <ul className={s.lines}>
            {items.map((item) => (
              <CartLine
                key={item.id}
                item={item}
                compact
                highlight={item.id === highlight}
                onQty={(it, qty) => update.mutate({ id: it.id, qty })}
                onRemove={removal.remove}
              />
            ))}
          </ul>
        </>
      )}
    </Drawer>
  );
}
