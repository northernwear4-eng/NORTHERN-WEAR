import { Sparkles } from 'lucide-react';
import { useTryOn } from '@/stores/tryOnStore';
import { preloadStudio } from '@/components/tryon/TryOnSheet';
import { Button } from '@/components/ui/Button';

/** "Try it on": opens the studio with this style (and fabric) already chosen. */
export function TryOnButton({ styleSlug, fabricId, selections, children = 'Try it on', variant = 'secondary', onOpen, ...rest }) {
  return (
    <Button
      {...rest}
      variant={variant}
      iconLeft={<Sparkles size={16} />}
      onMouseEnter={preloadStudio}
      onFocus={preloadStudio}
      onTouchStart={preloadStudio}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpen?.();
        useTryOn.getState().openStudio({ styleSlug, fabricId, selections });
      }}
    >
      {children}
    </Button>
  );
}
