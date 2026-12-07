import { useEffect, useState } from 'react';
import { AnimatePresence, m as motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Img } from '@/components/ui/Img';
import { useHomePhotos } from '@/hooks/useHomePhotos';
import { Reveal } from './Reveal';
import s from './Home.module.scss';

const messages = ['Reading your silhouette…', 'Matching the fabric drape…', 'Adjusting the sleeves…', 'Almost ready'];

export function TryOnBand() {
  const [i, setI] = useState(0);
  const art = useHomePhotos()('tryOn');
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % messages.length), 2200);
    return () => clearInterval(t);
  }, []);

  return (
    <section className={s.band} aria-labelledby="tryon-title">
      <Reveal className={s.bandCopy}>
        <p className={s.bandEyebrow}>
          <Sparkles size={14} aria-hidden="true" /> AI Try-On Studio
        </p>
        <h2 id="tryon-title" className={s.bandTitle}>
          See it on you before a single thread is cut
        </h2>
        <p className={s.bandText}>
          Upload one full-length photo. Choose a babban riga in champagne brocade, then a kaftan in sky cashmere, and see yourself in both
          within seconds. When you love it, one tap sends the look to your order.
        </p>
        <ul className={s.bandList}>
          <li>Your photo is private and deleted after 30 days</li>
          <li>Two free try-ons a day, ten with an account</li>
          <li>Shows the look, not the fit: your measurements take care of that</li>
        </ul>
        <div className={s.bandActions}>
          <Button to="/try-on" variant="gold" size="lg">
            Try it on yourself
          </Button>
          <Button to="/collections" variant="light" size="lg">
            Browse styles first
          </Button>
        </div>
      </Reveal>
      <div className={s.bandArt}>
        <Img src={art.src} alt={art.alt} fill sizes="(min-width: 1024px) 50vw, 100vw" position="50% 30%" />
        <span className={s.scan} aria-hidden="true" />
        <div className={s.scanChip} aria-hidden="true">
          <span className={s.scanDot} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
              {messages[i]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
