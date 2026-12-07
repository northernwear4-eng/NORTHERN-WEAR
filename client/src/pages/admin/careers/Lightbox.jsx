import { useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { assetUrl } from '@/lib/api';
import { IconButton, Modal } from '@/components/ui';
import s from './careersAdmin.module.scss';

/** Full-size portfolio photos: ← → (or the buttons) to step through, Esc to close. */
export function Lightbox({ photos, index, onIndex, onClose, title = 'Portfolio' }) {
  const open = index !== null && index >= 0;
  const count = photos.length;
  const go = (d) => onIndex((index + d + count) % count);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') onIndex((i) => (i + 1) % count);
      if (e.key === 'ArrowLeft') onIndex((i) => (i - 1 + count) % count);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, count, onIndex]);

  if (!open) return null;
  const p = photos[index];
  return (
    <Modal open onClose={onClose} title={`${title}: photo ${index + 1} of ${count}`} size="xl" sheetOnMobile={false} className={s.lightbox}>
      <figure className={s.lightFig}>
        <img src={assetUrl(p.url)} alt={p.caption || `Photo ${index + 1} of ${count}`} />
        {p.caption && <figcaption>{p.caption}</figcaption>}
      </figure>
      {count > 1 && (
        <div className={s.lightNav}>
          <IconButton label="Previous photo" variant="outline" onClick={() => go(-1)}>
            <ChevronLeft size={20} />
          </IconButton>
          <span aria-live="polite">
            {index + 1} / {count}
          </span>
          <IconButton label="Next photo" variant="outline" onClick={() => go(1)}>
            <ChevronRight size={20} />
          </IconButton>
        </div>
      )}
    </Modal>
  );
}
