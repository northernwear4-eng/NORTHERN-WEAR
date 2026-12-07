import clsx from 'clsx';
import { Heart } from 'lucide-react';
import { m as motion } from 'framer-motion';
import { toast } from 'sonner';
import { useWishlist } from '@/hooks/useWishlist';
import s from './commerce.module.scss';

/** Heart toggle. Guests keep hearts on this device until they sign in. */
export function WishlistButton({ styleId, styleName, variant = 'icon', className }) {
  const { has, set, authed } = useWishlist();
  const on = has(styleId);
  const toggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    set(styleId, !on);
    if (!on && !authed) toast('Saved on this device', { description: 'Sign in any time to keep your wishlist on every device.' });
  };
  const label = on ? `Remove ${styleName || 'style'} from wishlist` : `Save ${styleName || 'style'} to wishlist`;

  if (variant === 'text') {
    return (
      <button type="button" className={clsx(s.heartText, on && s.heartOn, className)} onClick={toggle} aria-pressed={on}>
        <Heart size={16} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />
        {on ? 'Saved' : 'Save'}
      </button>
    );
  }
  return (
    <button type="button" className={clsx(s.heart, on && s.heartOn, className)} onClick={toggle} aria-pressed={on} aria-label={label} title={label}>
      <motion.span key={String(on)} initial={{ scale: on ? 0.6 : 1 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
        <Heart size={18} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />
      </motion.span>
    </button>
  );
}
