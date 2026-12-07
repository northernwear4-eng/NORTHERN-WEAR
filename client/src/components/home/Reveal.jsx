import { useEffect, useRef, useState } from 'react';
import { m as motion, useInView } from 'framer-motion';
import { landedFromHtml } from '@/lib/landing';

const EASE = [0.22, 1, 0.36, 1];
const MARGIN = '0px 0px -80px 0px';

/**
 * Fades content up as it scrolls into view, once. Disabled for reduced motion via MotionConfig.
 *
 * On a prerendered page the visitor can already see (and read) everything above the fold
 * before the JavaScript arrives, so that content must never be hidden and faded back in.
 * There the HTML starts fully visible; once the page is live, only what's still below the
 * fold is tucked away (instantly, out of sight) to rise in as the reader scrolls to it.
 */
export function Reveal(props) {
  // Decided once per mount so the first render matches the HTML it attaches to.
  const [fromHtml] = useState(landedFromHtml);
  return fromHtml ? <SettledReveal {...props} /> : <ScrollReveal {...props} />;
}

function ScrollReveal({ children, delay = 0, y = 16, as = 'div', className, ...rest }) {
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: MARGIN }}
      transition={{ duration: 0.6, delay, ease: EASE }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

function SettledReveal({ children, delay = 0, y = 16, as = 'div', className, ...rest }) {
  const Tag = motion[as];
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: MARGIN });
  const [tucked, setTucked] = useState(false);

  useEffect(() => {
    // Already on screen, or scrolled past while the page loaded: leave it exactly as it is.
    if (ref.current && ref.current.getBoundingClientRect().top > window.innerHeight) setTucked(true);
  }, []);

  const hidden = tucked && !inView;
  return (
    <Tag
      ref={ref}
      className={className}
      initial={false}
      animate={hidden ? { opacity: 0, y } : { opacity: 1, y: 0 }}
      transition={hidden ? { duration: 0 } : { duration: 0.6, delay, ease: EASE }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
