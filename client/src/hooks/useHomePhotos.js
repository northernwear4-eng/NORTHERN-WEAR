import { useCallback } from 'react';
import { assetUrl } from '@/lib/api';
import { HOME_PHOTO_DEFAULTS } from '@/config/homePhotos';
import { useSite } from './useSite';

/**
 * The photo for a home page slot: the one an admin uploaded, or the designed one.
 *   const photo = useHomePhotos();  photo('heroLeft') → { src, alt }
 */
export function useHomePhotos() {
  const { home } = useSite();
  const saved = home?.photos;
  return useCallback(
    (slot) => {
      const custom = saved?.[slot];
      return custom?.url ? { src: assetUrl(custom.url), alt: custom.alt || '' } : HOME_PHOTO_DEFAULTS[slot];
    },
    [saved]
  );
}
