import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Search, Palette } from 'lucide-react';
import { catalogueApi, qk } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import s from './fabrics.module.scss';

const cap = (v) => v.charAt(0).toUpperCase() + v.slice(1);
/** A dot beside each colour filter, so you can scan the row by eye. */
const COLOUR_DOTS = {
  beige: '#d9c7a7',
  black: '#1c1c1c',
  blue: '#3b5f9e',
  brown: '#6b4a32',
  gold: '#c9a54e',
  green: '#2f6b47',
  grey: '#8c8c8c',
  orange: '#d97a2b',
  pink: '#e3a7b4',
  red: '#a8323a',
  white: '#ffffff',
  purple: '#6b4a8c',
  yellow: '#e6c84a',
  cream: '#f1e6cf',
  navy: '#1f2a4d',
};

export default function FabricsPage() {
  const [params, setParams] = useSearchParams();
  const material = params.get('material') || '';
  const colour = params.get('colour') || '';
  const [q, setQ] = useState(params.get('q') || '');

  const set = (k, v) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true, preventScrollReset: true }
    );

  useEffect(() => {
    const t = setTimeout(() => q !== (params.get('q') || '') && set('q', q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = { ...(material && { material }), ...(colour && { colour }), ...(params.get('q') && { q: params.get('q') }) };
  const { data, isLoading, isPlaceholderData } = useQuery({ queryKey: qk.fabrics(query), queryFn: () => catalogueApi.fabrics(query), placeholderData: keepPreviousData, staleTime: 5 * 60_000 });
  const fabrics = data?.data || [];
  const facets = data?.meta?.facets;

  return (
    <>
      <Seo title="Fabric library" description="Voile, shadda, brocade, atiku, lace, adire and more, with prices per yard." />
      <header className={s.hero}>
        <div className={s.heroInner}>
          <p className={s.eyebrow}>The fabric library</p>
          <h1 className={s.title}>Cloth we trust</h1>
          <p className={s.lead}>Every bolt here is in our Kano workshop: Swiss voile, Getzner shadda, atiku, French lace, hand-dyed adire. Touch them at a fitting, or choose here and we'll cut from the same bolt.</p>
        </div>
      </header>

      <div className={s.page}>
        <div className={s.toolbar}>
          <div className={s.chips} role="group" aria-label="Material">
            <button type="button" className={clsx(s.chip, !material && s.chipOn)} aria-pressed={!material} onClick={() => set('material', '')}>
              All
            </button>
            {facets?.materials.map((m) => (
              <button key={m} type="button" className={clsx(s.chip, material === m && s.chipOn)} aria-pressed={material === m} onClick={() => set('material', material === m ? '' : m)}>
                {cap(m)}
              </button>
            ))}
          </div>
          <label className={s.search}>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search fabrics" aria-label="Search fabrics" />
          </label>
        </div>
        {facets?.colours?.length > 0 && (
          <div className={s.colours} role="group" aria-label="Colour">
            {facets.colours.map((c) => (
              <button key={c} type="button" className={clsx(s.colour, colour === c && s.colourOn)} aria-pressed={colour === c} onClick={() => set('colour', colour === c ? '' : c)}>
                <span className={s.colourDot} style={{ background: COLOUR_DOTS[c] || 'var(--color-line-strong)' }} aria-hidden="true" />
                {cap(c)}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <ul className={s.grid}>
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i}>
                <Skeleton height={220} radius={12} />
              </li>
            ))}
          </ul>
        ) : fabrics.length === 0 ? (
          <EmptyState
            icon={<Palette />}
            title="No fabrics match"
            description="Try another material or colour. We can also source cloth you bring to us."
            action={
              <Button variant="secondary" onClick={() => (setQ(''), setParams({}, { replace: true }))}>
                Show all fabrics
              </Button>
            }
          />
        ) : (
          <ul className={clsx(s.grid, isPlaceholderData && s.stale)}>
            {fabrics.map((f) => (
              <li key={f.id}>
                <PrefetchLink to={`/fabrics/${f.slug}`} className={s.card}>
                  <span className={s.swatchBox}>
                    <FabricSwatch fabric={f} size="100%" className={s.bigSwatch} />
                  </span>
                  <span className={s.cardBody}>
                    <span className={s.material}>{f.material}</span>
                    <span className={s.name}>{f.name}</span>
                    <span className={s.price}>
                      {formatNaira(f.pricePerYard)} / yard {!f.inStock && <em className={s.order}>· made to order</em>}
                    </span>
                  </span>
                </PrefetchLink>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
