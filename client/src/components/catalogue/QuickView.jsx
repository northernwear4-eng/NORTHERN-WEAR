import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock } from 'lucide-react';
import { STYLE_CATEGORY_LABELS } from '@northwear/shared/constants';
import { catalogueApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Img } from '@/components/ui/Img';
import { Skeleton } from '@/components/ui/Skeleton';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import { TryOnButton } from './TryOnButton';
import s from './QuickView.module.scss';

export function QuickView({ style, onClose }) {
  const open = !!style;
  const { data, isLoading } = useQuery({ queryKey: qk.style(style?.slug), queryFn: () => catalogueApi.style(style.slug), enabled: open, staleTime: 5 * 60_000 });
  const detail = data || style;

  return (
    <Modal open={open} onClose={onClose} title={style?.name || 'Quick view'} hideTitle size="lg">
      {style && (
        <div className={s.wrap}>
          <div className={s.media}>
            <Img src={detail.images?.[0]?.url} alt={detail.images?.[0]?.alt || detail.name} ratio={4 / 5} sizes="(min-width: 768px) 360px, 90vw" />
          </div>
          <div className={s.info}>
            <p className={s.cat}>{STYLE_CATEGORY_LABELS[detail.category]}</p>
            <h2 className={s.name}>{detail.name}</h2>
            <p className={s.price}>From {formatNaira(detail.basePrice)}</p>
            <p className={s.muted}>
              <Clock size={14} aria-hidden="true" /> Ready in about {detail.turnaroundDays} days
            </p>
            {isLoading ? (
              <Skeleton lines={3} />
            ) : (
              <>
                {data?.description && <p className={s.desc}>{data.description}</p>}
                {data?.allowedFabrics?.length > 0 && (
                  <div>
                    <p className={s.label}>{data.allowedFabrics.length} fabrics</p>
                    <div className={s.swatches}>
                      {data.allowedFabrics.slice(0, 8).map((f) => (
                        <FabricSwatch key={f._id} fabric={f} size={26} title={f.name} />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
            <div className={s.actions}>
              {detail.tryOnEnabled && <TryOnButton styleSlug={detail.slug} variant="primary" onOpen={onClose} />}
              <Button variant="secondary" to={`/styles/${detail.slug}`} iconRight={<ArrowRight size={16} />} onClick={onClose}>
                Full details
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
