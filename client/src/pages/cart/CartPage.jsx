import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock, Lock, Ruler, ShoppingBag, Truck } from 'lucide-react';
import { formatNaira } from '@/lib/format';
import { preloadRoute } from '@/lib/routeRegistry';
import { useCart, useRemoveCartItem, useUpdateCartItem } from '@/hooks/useCart';
import { useRequireAuth } from '@/hooks/useAuth';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { CartLine } from '@/components/commerce/CartLine';
import s from './cart.module.scss';

export default function CartPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const requireAuth = useRequireAuth();
  const { data: cart, isPlaceholderData, isError, refetch } = useCart();
  const update = useUpdateCartItem();
  const removal = useRemoveCartItem();

  // Older links sent people to /cart?next=measurements; that step lives in checkout now.
  if (params.get('next')) return <Navigate to="/checkout" replace />;

  const items = cart?.items || [];
  const blocked = items.some((i) => i.available === false);
  const free = cart?.deliveryRules?.freeOver;
  const checkout = () => requireAuth(() => navigate('/checkout'), { reason: 'Sign in to check out. Your bag is saved and comes with you.' });

  let body;
  if (isPlaceholderData && !items.length) {
    body = (
      <div className={s.layout} aria-busy="true">
        <div style={{ display: 'grid', gap: 16 }}>
          <Skeleton height={140} radius={12} />
          <Skeleton height={140} radius={12} />
        </div>
        <Skeleton height={260} radius={12} />
      </div>
    );
  } else if (isError) {
    body = <EmptyState title="We couldn’t open your bag" description="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />;
  } else if (!items.length) {
    body = (
      <EmptyState
        icon={<ShoppingBag />}
        title="Your bag is empty"
        description="Choose a style, pick your fabric and details, and it will wait here while you browse."
        action={<Button to="/collections">Browse styles</Button>}
      />
    );
  } else {
    body = (
      <div className={s.layout}>
        <section aria-label="Items in your bag">
          {free > 0 && cart.subtotal < free && (
            <p className={s.freeBar}>
              <Truck size={15} aria-hidden="true" /> Add {formatNaira(free - cart.subtotal)} more for free delivery anywhere in Nigeria.
            </p>
          )}
          <ul className={s.lines}>
            {items.map((item) => (
              <CartLine key={item.id} item={item} onQty={(it, qty) => update.mutate({ id: it.id, qty })} onRemove={removal.remove}>
                {item.style && item.available !== false && (
                  <Button variant="link" size="sm" to={`/customise/${item.style.slug}${item.fabric ? `?fabric=${item.fabric.id}` : ''}`} className={s.again}>
                    Make another in a different fabric
                  </Button>
                )}
              </CartLine>
            ))}
          </ul>
        </section>

        <aside className={s.aside} aria-label="Bag summary">
          <div className={s.card}>
            <div className={s.subtotal}>
              <span>Subtotal</span>
              <strong aria-live="polite">{formatNaira(cart.subtotal)}</strong>
            </div>
            <p className={s.small}>Fabric, tailoring and finishing are included. Delivery is worked out at checkout.</p>
            <Button size="lg" fullWidth iconLeft={<Lock size={16} />} onClick={checkout} disabled={blocked} onMouseEnter={() => preloadRoute('/checkout')} onFocus={() => preloadRoute('/checkout')}>
              Checkout
            </Button>
            {blocked && <p className={s.warn}>Remove the retired item to continue.</p>}
            <ul className={s.points}>
              <li>
                <Ruler size={15} aria-hidden="true" /> Use saved measurements, add them now, or send them later.
              </li>
              <li>
                <CalendarClock size={15} aria-hidden="true" /> Pay in full, or a {cart.depositPct}% deposit and the rest when it’s ready.
              </li>
              <li>
                <Truck size={15} aria-hidden="true" /> Collect from the workshop in Kano, or we deliver anywhere in Nigeria.
              </li>
            </ul>
          </div>
        </aside>
      </div>
    );
  }

  return (
    <div className={s.page}>
      <Seo title="Your bag" noindex />
      <header className={s.head}>
        <p className={s.eyebrow}>Your bag</p>
        <h1 className={s.title}>{items.length ? `${cart.itemCount} ${cart.itemCount === 1 ? 'garment' : 'garments'}, made for you` : 'Your bag'}</h1>
      </header>
      {body}
      {items.length > 0 && (
        <div className={s.sticky} data-sticky-cta>
          <div>
            <p className={s.stickyLabel}>Subtotal</p>
            <p className={s.stickyPrice}>{formatNaira(cart.subtotal)}</p>
          </div>
          <Button onClick={checkout} disabled={blocked} iconLeft={<Lock size={15} />}>
            Checkout
          </Button>
        </div>
      )}
    </div>
  );
}
