import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { qk, wishlistApi } from '@/lib/endpoints';
import { takeGuestWishlist } from '@/hooks/useWishlist';

/**
 * When someone signs in or out, the bag and wishlist change hands (the server
 * merges the guest bag on sign-in). Refresh them, and fold the guest's
 * hearts into the account.
 */
export function CommerceSync() {
  const userId = useAuthStore((s) => s.user?.id || null);
  const status = useAuthStore((s) => s.status);
  const qc = useQueryClient();
  const prev = useRef(userId);

  useEffect(() => {
    if (status === 'checking' || status === 'idle') return;
    if (prev.current === userId) return;
    prev.current = userId;
    qc.invalidateQueries({ queryKey: qk.cart });
    if (userId) {
      const guest = takeGuestWishlist();
      if (guest.length) wishlistApi.merge(guest).then((w) => qc.setQueryData(qk.wishlist, w)).catch(() => {});
    } else {
      qc.removeQueries({ queryKey: ['me'] });
    }
  }, [userId, status, qc]);
  return null;
}
