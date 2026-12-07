import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, m as motion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { contentApi, qk } from '@/lib/endpoints';
import { Img } from '@/components/ui/Img';
import { Skeleton } from '@/components/ui/Skeleton';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import s from './Home.module.scss';

export function Testimonials() {
  const { data, isLoading, isError } = useQuery({ queryKey: qk.testimonials, queryFn: contentApi.testimonials, staleTime: 5 * 60_000 });
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const backdrop = useHomePhotos()('testimonials');
  const items = data || [];

  useEffect(() => {
    if (items.length < 2 || paused) return;
    const t = setInterval(() => setI((n) => (n + 1) % items.length), 7000);
    return () => clearInterval(t);
  }, [items.length, paused]);

  if (isError || (!isLoading && !items.length)) return null;
  const current = items[i];

  return (
    <section className={s.quoteSection} aria-labelledby="quote-title" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <Img src={backdrop.src} alt="" fill sizes="100vw" />
      <div className={s.quoteShade} aria-hidden="true" />
      <div className={s.quoteCard}>
        <h2 id="quote-title" className="visually-hidden">
          What our clients say
        </h2>
        {isLoading ? (
          <div style={{ width: '100%' }}>
            <Skeleton lines={3} />
          </div>
        ) : (
          <>
            <AnimatePresence mode="wait" initial={false}>
              <motion.figure key={i} className={s.quoteFigure} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} aria-live="polite">
                <blockquote className={s.quoteText}>“{current.quote}”</blockquote>
                <figcaption className={s.quoteBy}>
                  {current.name} <span>· {current.context}</span>
                </figcaption>
              </motion.figure>
            </AnimatePresence>
            {items.length > 1 && (
              <div className={s.quoteNav}>
                <button type="button" onClick={() => setI((i - 1 + items.length) % items.length)} aria-label="Previous testimonial">
                  <ChevronLeft size={18} />
                </button>
                <span className={s.quoteDots} aria-hidden="true">
                  {items.map((_, n) => (
                    <span key={n} data-active={n === i || undefined} />
                  ))}
                </span>
                <button type="button" onClick={() => setI((i + 1) % items.length)} aria-label="Next testimonial">
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
