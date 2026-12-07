import { useEffect, useRef, useState } from 'react';
import { animate } from 'framer-motion';
import { formatNaira } from '@/lib/format';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';

/** A price that counts to its new value instead of jumping. */
export function PriceTicker({ value, className }) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    if (reduced) {
      setShown(value);
      from.current = value;
      return undefined;
    }
    const controls = animate(from.current, value, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setShown(v),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduced]);

  return (
    <span className={className}>
      <span aria-hidden="true">{formatNaira(shown)}</span>
      <span className="visually-hidden" aria-live="polite">
        {formatNaira(value)}
      </span>
    </span>
  );
}
