import { lazy, Suspense } from 'react';
import { useTryOn } from '@/stores/tryOnStore';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { Modal } from '@/components/ui/Modal';
import { Drawer } from '@/components/ui/Drawer';
import { StudioSkeleton } from './StudioSkeleton';

const TryOnStudio = lazy(() => import('./TryOnStudio'));
export const preloadStudio = () => import('./TryOnStudio');

/** The studio as an overlay: a full-height sheet on phones, a side drawer on desktop. */
export function TryOnSheet() {
  const isOpen = useTryOn((s) => s.isOpen);
  const close = useTryOn((s) => s.close);
  const isMobile = useIsMobile();

  const body = (
    <Suspense fallback={<StudioSkeleton />}>
      <TryOnStudio variant="sheet" onClose={close} />
    </Suspense>
  );

  if (isMobile) {
    return (
      <Modal open={isOpen} onClose={close} title="Try-On Studio" hideTitle className="tryon-sheet">
        {body}
      </Modal>
    );
  }
  return (
    <Drawer open={isOpen} onClose={close} title="Try-On Studio" width={620}>
      {body}
    </Drawer>
  );
}
