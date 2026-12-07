import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { toast } from 'sonner';
import {
  Bookmark,
  BookmarkCheck,
  Camera,
  Columns2,
  Download,
  Info,
  Palette,
  Share2,
  ShoppingBag,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { assetUrl } from '@/lib/api';
import { catalogueApi, tryOnApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { useRequireAuth } from '@/hooks/useAuth';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useTryOn } from '@/stores/tryOnStore';
import { Button } from '@/components/ui/Button';
import { Img } from '@/components/ui/Img';
import { CompareSlider } from './CompareSlider';
import { PinchZoom } from './PinchZoom';
import { FabricSwatch } from './FabricSwatch';
import { useTryOnStyles } from './GarmentStep';
import { useStartTryOn } from './useStartTryOn';
import s from './studio.module.scss';

async function downloadImage(url, name) {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error('download');
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return blob;
}

export function ResultView({ onClose, variant }) {
  const job = useTryOn((st) => st.job);
  const photo = useTryOn((st) => st.photo);
  const newLook = useTryOn((st) => st.newLook);
  const setGarment = useTryOn((st) => st.setGarment);
  const updateJob = useTryOn((st) => st.updateJob);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const requireAuth = useRequireAuth();
  const isMobile = useIsMobile();
  const start = useStartTryOn();
  const [mode, setMode] = useState('slider');
  const [panel, setPanel] = useState(null); // 'fabric' | null

  const { data: style } = useQuery({
    queryKey: qk.style(job.style?.slug),
    queryFn: () => catalogueApi.style(job.style.slug),
    enabled: !!job.style?.slug,
    staleTime: 5 * 60_000,
  });
  const { data: others } = useTryOnStyles();

  const before = assetUrl(job.personImageUrl || photo?.url);
  const after = assetUrl(job.resultImageUrl);
  const ratio = photo?.width && photo?.height ? photo.width / photo.height : 3 / 4;
  const fileName = `north-wear-${job.style?.slug || 'try-on'}.jpg`;

  const refresh = (patch) => {
    updateJob({ ...job, ...patch });
    queryClient.invalidateQueries({ queryKey: ['tryon', 'jobs'] });
  };

  const rate = useMutation({
    mutationFn: (rating) => tryOnApi.feedback(job.id, rating),
    onMutate: (rating) => refresh({ rating }),
    onSuccess: (_d, rating) =>
      toast.success(
        rating === 1
          ? 'Thanks! Glad you like it.'
          : "Thanks for telling us. We'll use it to improve."
      ),
    onError: (err) => toast.error(err.message),
  });

  const save = useMutation({
    mutationFn: () => tryOnApi.update(job.id, { savedToGallery: !job.savedToGallery }),
    onMutate: () => refresh({ savedToGallery: !job.savedToGallery }),
    onSuccess: (j) =>
      toast.success(j.savedToGallery ? 'Saved to your try-ons.' : 'Removed from your try-ons.'),
    onError: (err) => {
      refresh({ savedToGallery: job.savedToGallery });
      toast.error(err.message);
    },
  });

  const order = useMutation({
    mutationFn: () => tryOnApi.addToCart(job.id),
    onSuccess: () => {
      refresh({ convertedToCart: true });
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.removeQueries({ queryKey: ['me', 'checkout'] });
      toast.success(`${job.style?.name || 'Your look'} is in your bag`, {
        description: 'Checkout is ready: your details are filled in.',
      });
      onClose?.();
      navigate('/checkout');
    },
    onError: (err) => toast.error(err.message),
  });

  async function share() {
    const shareUrl = new URL(assetUrl(job.shareUrl), window.location.origin).toString();
    const text = `My North Wear try-on: the ${job.style?.name}`;
    try {
      if (navigator.canShare) {
        const res = await fetch(after, { credentials: 'include' });
        const file = new File([await res.blob()], fileName, { type: 'image/jpeg' });
        if (navigator.canShare({ files: [file] }))
          return await navigator.share({ files: [file], title: text, text });
      }
      if (navigator.share) return await navigator.share({ title: text, text, url: shareUrl });
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Link copied', { description: 'It works for 7 days.' });
    } catch (err) {
      if (err?.name !== 'AbortError') toast.error("Couldn't share. Try downloading instead.");
    }
  }

  const tryStyle = (st) => {
    setGarment({ styleSlug: st.slug });
    start.mutate({ styleId: st.id });
  };

  // Preview mode (no AI provider configured): the result is a style board, so no slider or rating.
  const preview = !!job.preview;
  const exact = new Set(style?.tryOn?.exactFabrics || []);
  const otherStyles = (others?.data || []).filter((st) => st.id !== job.style?.id).slice(0, 10);

  return (
    <div className={s.step}>
      <div className={s.resultHead}>
        <div>
          <p className={s.eyebrow}>{preview ? 'Your style board' : 'Your look'}</p>
          <h3 className={s.stepTitle}>{job.style?.name}</h3>
          {job.fabric && (
            <p className={s.muted}>
              <FabricSwatch fabric={job.fabric} size={14} /> {job.fabric.name}
            </p>
          )}
        </div>
        {!isMobile && !preview && (
          <div className={s.segmented} role="group" aria-label="Comparison view">
            <button
              type="button"
              aria-pressed={mode === 'slider'}
              onClick={() => setMode('slider')}
            >
              <SlidersHorizontal size={15} aria-hidden="true" /> Slider
            </button>
            <button type="button" aria-pressed={mode === 'side'} onClick={() => setMode('side')}>
              <Columns2 size={15} aria-hidden="true" /> Side by side
            </button>
          </div>
        )}
      </div>

      {preview ? (
        <PinchZoom enabled={isMobile}>
          <figure className={s.board}>
            <img
              src={after}
              alt={`Your photo beside the ${job.style?.name || 'style'}${job.fabric ? ` in ${job.fabric.name}` : ''}`}
            />
          </figure>
        </PinchZoom>
      ) : mode === 'side' && !isMobile ? (
        <div className={s.sideBySide}>
          <figure>
            <img src={before} alt="Your original photo" style={{ aspectRatio: String(ratio) }} />
            <figcaption>Before</figcaption>
          </figure>
          <figure>
            <img
              src={after}
              alt="You wearing the garment (AI preview)"
              style={{ aspectRatio: String(ratio) }}
            />
            <figcaption>After</figcaption>
          </figure>
        </div>
      ) : (
        <PinchZoom enabled={isMobile}>
          <CompareSlider before={before} after={after} ratio={ratio} />
        </PinchZoom>
      )}
      {isMobile && (
        <p className={s.hint}>{preview ? 'Pinch to zoom' : 'Drag to compare · pinch to zoom'}</p>
      )}
      {preview && (
        <p className={clsx(s.notice, s.previewNote)}>
          <Info size={14} aria-hidden="true" />
          <span>
            AI fitting is switched off at the moment, so this shows your photo beside the style
            rather than wearing it. Order it and we cut it to your own measurements.
          </span>
        </p>
      )}

      {job.usedClosestFabric && (
        <p className={s.mutedSmall}>
          <Info size={13} aria-hidden="true" /> Shown in the closest available fabric.
        </p>
      )}

      {!preview && (
        <div className={s.rateRow}>
          <span className={s.muted}>Does this look right?</span>
          <div className={s.rateBtns}>
            <button
              type="button"
              className={clsx(s.rateBtn, job.rating === 1 && s.rateOn)}
              aria-pressed={job.rating === 1}
              aria-label="Looks good"
              onClick={() => rate.mutate(1)}
            >
              <ThumbsUp size={17} />
            </button>
            <button
              type="button"
              className={clsx(s.rateBtn, job.rating === -1 && s.rateOn)}
              aria-pressed={job.rating === -1}
              aria-label="Doesn't look right"
              onClick={() => rate.mutate(-1)}
            >
              <ThumbsDown size={17} />
            </button>
          </div>
        </div>
      )}

      <Button
        size="lg"
        fullWidth
        iconLeft={<ShoppingBag size={18} />}
        loading={order.isPending}
        onClick={() =>
          requireAuth(() => order.mutate(), {
            reason: 'Sign in to order this look. Your try-on comes with you.',
          })
        }
      >
        Order this look{job.style?.basePrice ? ` · from ${formatNaira(job.style.basePrice)}` : ''}
      </Button>

      <div className={s.toolRow}>
        <button
          type="button"
          className={clsx(s.tool, panel === 'fabric' && s.toolOn)}
          onClick={() => setPanel(panel === 'fabric' ? null : 'fabric')}
          aria-expanded={panel === 'fabric'}
        >
          <Palette size={18} aria-hidden="true" /> Fabric
        </button>
        <button
          type="button"
          className={s.tool}
          onClick={() =>
            downloadImage(after, fileName).catch(() =>
              toast.error('Download failed. Please try again.')
            )
          }
        >
          <Download size={18} aria-hidden="true" /> Download
        </button>
        <button type="button" className={s.tool} onClick={share}>
          <Share2 size={18} aria-hidden="true" /> Share
        </button>
        <button
          type="button"
          className={s.tool}
          onClick={() => save.mutate()}
          aria-pressed={job.savedToGallery}
        >
          {job.savedToGallery ? (
            <BookmarkCheck size={18} aria-hidden="true" />
          ) : (
            <Bookmark size={18} aria-hidden="true" />
          )}
          {job.savedToGallery ? 'Saved' : 'Save'}
        </button>
      </div>

      {panel === 'fabric' && style?.allowedFabrics?.length > 0 && (
        <div className={s.fabricPanel}>
          <p className={s.label}>Try it in another fabric</p>
          <div className={s.swatchRow}>
            {style.allowedFabrics.map((f) => (
              <button
                key={f._id}
                type="button"
                className={s.swatchOption}
                title={f.name}
                disabled={start.isPending}
                onClick={() => {
                  setGarment({ styleSlug: style.slug, fabricId: String(f._id) });
                  start.mutate({
                    styleId: style.id,
                    fabricId: String(f._id),
                    selections: job.selections,
                  });
                }}
              >
                <FabricSwatch fabric={f} size={40} selected={String(f._id) === job.fabric?.id} />
                {exact.has(String(f._id)) && <span className={s.exactDot} aria-hidden="true" />}
                <span className="visually-hidden">Try in {f.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {otherStyles.length > 0 && (
        <section aria-labelledby="try-another">
          <h4 id="try-another" className={s.label}>
            Try another style <span className={s.muted}>· one tap, same photo</span>
          </h4>
          <ul className={s.carousel}>
            {otherStyles.map((st) => (
              <li key={st.id}>
                <button
                  type="button"
                  className={s.carouselItem}
                  onClick={() => tryStyle(st)}
                  disabled={start.isPending}
                >
                  <Img src={st.images[0]?.url} alt="" ratio={4 / 5} sizes="112px" />
                  <span>{st.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={s.resultFoot}>
        <Button
          variant="link"
          size="sm"
          iconLeft={<Camera size={15} />}
          onClick={() => newLook('photo')}
        >
          New photo
        </Button>
        {variant === 'sheet' && style && (
          <Button variant="link" size="sm" to={`/styles/${style.slug}`} onClick={onClose}>
            View style details
          </Button>
        )}
      </div>
      <p className={s.disclaimer}>
        {preview
          ? 'This board is a guide to help you choose.'
          : 'This is an AI preview to help you choose.'}{' '}
        Your garment is cut to your own measurements, so the real fit, drape and colour will be
        truer than any picture.
      </p>
    </div>
  );
}
