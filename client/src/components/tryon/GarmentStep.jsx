import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowLeft, Check, Info, Sparkles } from 'lucide-react';
import { STYLE_CATEGORY_LABELS } from '@northwear/shared/constants';
import { catalogueApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { useTryOn } from '@/stores/tryOnStore';
import { Button } from '@/components/ui/Button';
import { Img } from '@/components/ui/Img';
import { Skeleton } from '@/components/ui/Skeleton';
import { FabricSwatch } from './FabricSwatch';
import { useStartTryOn } from './useStartTryOn';
import s from './studio.module.scss';

export const useTryOnStyles = () =>
  useQuery({ queryKey: qk.styles({ tryOn: 'true', limit: 48 }), queryFn: () => catalogueApi.styles({ tryOn: 'true', limit: 48 }), staleTime: 5 * 60_000 });

function StyleGrid({ onPick, current }) {
  const { data, isLoading } = useTryOnStyles();
  const [cat, setCat] = useState('all');
  const styles = data?.data || [];
  const cats = [...new Set(styles.map((st) => st.category))];
  const shown = cat === 'all' ? styles : styles.filter((st) => st.category === cat);

  return (
    <>
      <div className={s.chips} role="group" aria-label="Filter by category">
        {['all', ...cats].map((c) => (
          <button key={c} type="button" className={clsx(s.chip, cat === c && s.chipOn)} aria-pressed={cat === c} onClick={() => setCat(c)}>
            {c === 'all' ? 'All' : STYLE_CATEGORY_LABELS[c] || c}
          </button>
        ))}
      </div>
      <ul className={s.styleGrid}>
        {isLoading
          ? Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <Skeleton height={180} radius={10} />
              </li>
            ))
          : shown.map((st) => (
              <li key={st.id}>
                <button type="button" className={clsx(s.styleTile, current === st.slug && s.styleTileOn)} onClick={() => onPick(st)} aria-pressed={current === st.slug}>
                  <Img src={st.images[0]?.url} alt="" ratio={4 / 5} sizes="160px" />
                  <span className={s.styleTileName}>{st.name}</span>
                  <span className={s.styleTilePrice}>{formatNaira(st.basePrice)}</span>
                  {current === st.slug && (
                    <span className={s.tick}>
                      <Check size={12} strokeWidth={3} aria-hidden="true" />
                    </span>
                  )}
                </button>
              </li>
            ))}
      </ul>
    </>
  );
}

export function GarmentStep({ onBack }) {
  const styleSlug = useTryOn((st) => st.styleSlug);
  const fabricId = useTryOn((st) => st.fabricId);
  const selections = useTryOn((st) => st.selections);
  const setGarment = useTryOn((st) => st.setGarment);
  const [browsing, setBrowsing] = useState(!styleSlug);
  const start = useStartTryOn();

  const { data: style, isLoading } = useQuery({ queryKey: qk.style(styleSlug), queryFn: () => catalogueApi.style(styleSlug), enabled: !!styleSlug && !browsing, staleTime: 5 * 60_000 });

  const fabrics = style?.allowedFabrics || [];
  const chosenFabric = fabrics.find((f) => String(f._id) === fabricId) || fabrics.find((f) => String(f._id) === style?.defaultFabric) || fabrics[0];
  const exact = new Set(style?.tryOn?.exactFabrics || []);
  const closest = chosenFabric && fabricId && !exact.has(String(chosenFabric._id));

  if (browsing) {
    return (
      <div className={s.step}>
        <header className={s.stepHead}>
          <h3 className={s.stepTitle}>What would you like to try on?</h3>
          <p className={s.stepLead}>Every style here can be tried on with your photo.</p>
        </header>
        <StyleGrid
          current={styleSlug}
          onPick={(st) => {
            setGarment({ styleSlug: st.slug });
            setBrowsing(false);
          }}
        />
        <div className={s.actions}>
          <Button variant="ghost" iconLeft={<ArrowLeft size={18} />} onClick={styleSlug ? () => setBrowsing(false) : onBack}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={s.step}>
      <header className={s.stepHead}>
        <h3 className={s.stepTitle}>Your garment</h3>
        <p className={s.stepLead}>Pick a fabric, then we'll dress you in it.</p>
      </header>

      {isLoading || !style ? (
        <div className={s.garmentCard}>
          <Skeleton width={120} height={150} radius={10} />
          <div style={{ flex: 1, display: 'grid', gap: 10 }}>
            <Skeleton height={20} width="70%" />
            <Skeleton height={14} width="40%" />
          </div>
        </div>
      ) : (
        <>
          <div className={s.garmentCard}>
            <div className={s.garmentImg}>
              <Img src={style.images?.[0]?.url} alt={style.name} ratio={4 / 5} sizes="140px" />
            </div>
            <div>
              <p className={s.eyebrow}>{STYLE_CATEGORY_LABELS[style.category]}</p>
              <p className={s.garmentName}>{style.name}</p>
              <p className={s.muted}>From {formatNaira(style.basePrice)}</p>
              <Button variant="link" size="sm" onClick={() => setBrowsing(true)}>
                Change style
              </Button>
            </div>
          </div>

          {!style.tryOn?.available ? (
            <p className={s.notice}>
              <Info size={16} aria-hidden="true" /> This style isn't ready for try-on yet. Pick another one, or book a fitting to see it in person.
            </p>
          ) : (
            fabrics.length > 0 && (
              <fieldset className={s.fabricSet}>
                <legend className={s.label}>
                  Fabric <span className={s.muted}>· {chosenFabric?.name}</span>
                </legend>
                <div className={s.swatchRow}>
                  {fabrics.map((f) => {
                    const on = String(f._id) === String(chosenFabric?._id);
                    return (
                      <label key={f._id} className={s.swatchOption} title={f.name}>
                        <input
                          type="radio"
                          name="tryon-fabric"
                          className="visually-hidden"
                          checked={on}
                          onChange={() => setGarment({ styleSlug, fabricId: String(f._id), selections })}
                        />
                        <FabricSwatch fabric={f} size={40} selected={on} />
                        {exact.has(String(f._id)) && <span className={s.exactDot} aria-label="Photographed in this fabric" />}
                        <span className="visually-hidden">{f.name}</span>
                      </label>
                    );
                  })}
                </div>
                {closest && (
                  <p className={s.mutedSmall}>
                    <Info size={13} aria-hidden="true" /> Shown in the closest available fabric. Your garment will be cut in {chosenFabric.name}.
                  </p>
                )}
              </fieldset>
            )
          )}
        </>
      )}

      <div className={s.actions}>
        <Button variant="ghost" iconLeft={<ArrowLeft size={18} />} onClick={onBack}>
          Photo
        </Button>
        <Button
          iconLeft={<Sparkles size={17} />}
          loading={start.isPending}
          disabled={!style?.tryOn?.available}
          onClick={() => start.mutate({ styleId: style.id, fabricId: fabricId && chosenFabric ? String(chosenFabric._id) : null, selections })}
        >
          Create my look
        </Button>
      </div>
    </div>
  );
}
