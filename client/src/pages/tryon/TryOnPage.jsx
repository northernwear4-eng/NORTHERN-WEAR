import { lazy, Suspense, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Lock, Shirt, Sparkles, Timer } from 'lucide-react';
import { useTryOn } from '@/stores/tryOnStore';
import { Seo } from '@/components/layout/Seo';
import { StudioSkeleton } from '@/components/tryon/StudioSkeleton';
import s from './tryon.module.scss';

const TryOnStudio = lazy(() => import('@/components/tryon/TryOnStudio'));

/** /try-on: the studio as a full page. ?style=<slug>&fabric=<id> pre-selects a garment. */
export default function TryOnPage() {
  const [params] = useSearchParams();

  useEffect(() => {
    const styleSlug = params.get('style');
    // Inline here, so the overlay version stays closed.
    useTryOn.setState({ isOpen: false });
    if (styleSlug) useTryOn.getState().openStudio({ styleSlug, fabricId: params.get('fabric') || undefined });
    useTryOn.setState({ isOpen: false, readyUnseen: false });
  }, [params]);

  return (
    <>
      <Seo title="Try-On Studio" description="Upload one full-length photo and see yourself in any North Wear style and fabric in seconds." />
      <div className={s.page}>
        <aside className={s.intro}>
          <p className={s.eyebrow}>
            <Sparkles size={14} aria-hidden="true" /> AI Try-On Studio
          </p>
          <h1 className={s.title}>See it on you before we cut a thing</h1>
          <p className={s.lead}>One photo of you, any style in the collection, any fabric we stock. It takes about ten seconds.</p>
          <ul className={s.points}>
            <li>
              <Timer size={18} aria-hidden="true" />
              <span>
                <strong>Quick.</strong> Most looks are ready in under 15 seconds. Close the page and we'll tell you when it's done.
              </span>
            </li>
            <li>
              <Shirt size={18} aria-hidden="true" />
              <span>
                <strong>Then make it real.</strong> Order the exact look you tried, cut to your measurements.
              </span>
            </li>
            <li>
              <Lock size={18} aria-hidden="true" />
              <span>
                <strong>Private.</strong> Only you see your photos. They're deleted after 30 days, or straight away if you ask.
              </span>
            </li>
          </ul>
        </aside>
        <section className={s.card} aria-label="Try-on studio">
          <Suspense fallback={<StudioSkeleton />}>
            <TryOnStudio variant="page" />
          </Suspense>
        </section>
      </div>
    </>
  );
}
