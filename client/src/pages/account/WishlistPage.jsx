import { Heart } from 'lucide-react';
import { useWishlist } from '@/hooks/useWishlist';
import { Seo } from '@/components/layout/Seo';
import { Button, EmptyState } from '@/components/ui';
import { StyleCard, StyleCardSkeleton } from '@/components/catalogue/StyleCard';
import s from './shop.module.scss';

export default function WishlistPage() {
  const { items, isLoading } = useWishlist();
  const list = items || [];
  return (
    <>
      <Seo title="Wishlist" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Wishlist</p>
          <h1 className={s.title}>Styles you’ve saved</h1>
          <p className={s.intro}>Tap the heart on any style to keep it here. Open one to choose your fabric and details.</p>
        </div>
      </header>
      {isLoading ? (
        <div className={s.styleGrid}>
          {[0, 1, 2].map((i) => (
            <StyleCardSkeleton key={i} />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon={<Heart />} title="Nothing saved yet" description="When something catches your eye, tap the heart. It will wait for you here." action={<Button to="/collections">Browse styles</Button>} />
      ) : (
        <div className={s.styleGrid}>
          {list.map((style) => (
            <StyleCard key={style.id} style={style} sizes="(min-width: 1024px) 22vw, 45vw" />
          ))}
        </div>
      )}
    </>
  );
}
