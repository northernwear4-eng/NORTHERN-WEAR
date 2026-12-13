import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarClock, Lock, Ruler, ShoppingBag, Truck } from 'lucide-react';
import { isTailored } from '@northwear/shared/pricing';
import { formatNaira } from '@/lib/format';
import { preloadRoute } from '@/lib/routeRegistry';
import { useCart, useRemoveCartItem, useUpdateCartItem } from '@/hooks/useCart';
import { useRequireAuth } from '@/hooks/useAuth';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { CartLine } from '@/components/commerce/CartLine';
import s from './cart.module.scss';

/**
 * "2 garments, made for you", "3 things from the Market", or "4 things in your bag" for a mix.
 * Market cloth we're sewing counts as a garment.
 */
function bagTitle(items, count) {
  if (!items.length) return 'Your bag';
  const things = `${count} ${count === 1 ? 'thing' : 'things'}`;
  if (!items.some(isTailored)) return `${things} from the Market`;
  if (items.every(isTailored))
    return `${count} ${count === 1 ? 'garment' : 'garments'}, made for you`;
  return `${things} in your bag`;
}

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
  // Workshop work (garments, and Market cloth we sew) is measured and can go on a deposit;
  // Market goods themselves, cloth included, are always paid in full.
  const tailored = items.filter(isTailored);
  const market = items.some((i) => i.kind === 'product');
  const free = cart?.deliveryRules?.freeOver;
  const checkout = () =>
    requireAuth(() => navigate('/checkout'), {
      reason: 'Sign in to check out. Your bag is saved and comes with you.',
    });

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
    body = (
      <EmptyState
        title="We couldn’t open your bag"
        description="Check your connection and try again."
        action={<Button onClick={() => refetch()}>Try again</Button>}
      />
    );
  } else if (!items.length) {
    body = (
      <EmptyState
        icon={<ShoppingBag />}
        title="Your bag is empty"
        description="Choose a style to have made for you, or pick up cloth, caps and ready-to-wear from the Market."
        action={
          <div className={s.emptyActions}>
            <Button to="/collections">Browse styles</Button>
            <Button to="/market" variant="secondary">
              Visit the Market
            </Button>
          </div>
        }
      />
    );
  } else {
    body = (
      <div className={s.layout}>
        <section aria-label="Items in your bag">
          {free > 0 && cart.subtotal < free && (
            <p className={s.freeBar}>
              <Truck size={15} aria-hidden="true" /> Add {formatNaira(free - cart.subtotal)} more
              for free delivery anywhere in Nigeria.
            </p>
          )}
          <ul className={s.lines}>
            {items.map((item) => (
              <CartLine
                key={item.id}
                item={item}
                onQty={(it, qty) => update.mutate({ id: it.id, qty })}
                onRemove={removal.remove}
              >
                {item.kind !== 'product' && item.style && !item.style.custom && item.available !== false && (
                  <Button
                    variant="link"
                    size="sm"
                    to={`/customise/${item.style.slug}${item.fabric ? `?fabric=${item.fabric.id}` : ''}`}
                    className={s.again}
                  >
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
            <p className={s.small}>
              {tailored.length
                ? 'Fabric, tailoring and finishing are included.'
                : 'Ready to go: we pack Market orders within two days.'}{' '}
              Delivery is worked out at checkout.
            </p>
            <Button
              size="lg"
              fullWidth
              iconLeft={<Lock size={16} />}
              onClick={checkout}
              disabled={blocked}
              onMouseEnter={() => preloadRoute('/checkout')}
              onFocus={() => preloadRoute('/checkout')}
            >
              Checkout
            </Button>
            {blocked && (
              <p className={s.warn}>
                Something in your bag has changed. Fix or remove the marked item to continue.
              </p>
            )}
            <ul className={s.points}>
              {tailored.length > 0 && (
                <li>
                  <Ruler size={15} aria-hidden="true" /> Use saved measurements, add them now, or
                  send them later.
                </li>
              )}
              <li>
                <CalendarClock size={15} aria-hidden="true" />{' '}
                {!tailored.length
                  ? 'Market items are paid in full at checkout.'
                  : market
                    ? `Tailoring can start with a ${cart.depositPct}% deposit. Market goods and cloth are paid in full.`
                    : `Pay in full, or a ${cart.depositPct}% deposit and the rest when it’s ready.`}
              </li>
              <li>
                <Truck size={15} aria-hidden="true" /> Collect from the workshop in Kano, or we
                deliver anywhere in Nigeria.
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
        <h1 className={s.title}>{bagTitle(items, cart?.itemCount)}</h1>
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
