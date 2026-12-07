import { Toaster as Sonner } from 'sonner';
import { useThemeStore } from '@/stores/uiStore';
import { useIsMobile } from '@/hooks/useMediaQuery';

/** Themed toast host. Use `import { toast } from 'sonner'` anywhere. */
export function Toaster() {
  const theme = useThemeStore((s) => s.theme);
  const isMobile = useIsMobile();
  return (
    <Sonner
      theme={theme}
      position={isMobile ? 'top-center' : 'bottom-right'}
      closeButton
      richColors={false}
      offset={isMobile ? 12 : 24}
      toastOptions={{
        style: {
          fontFamily: 'var(--font-body)',
          borderRadius: '10px',
          border: '1px solid var(--color-line)',
          background: 'var(--color-surface-raised)',
          color: 'var(--color-ink)',
          boxShadow: 'var(--shadow-2)',
        },
      }}
    />
  );
}
