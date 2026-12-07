import { useQuery } from '@tanstack/react-query';
import { Pencil, Scissors, ShoppingBag, Trash2 } from 'lucide-react';
import { designsApi, qk } from '@/lib/endpoints';
import { formatDate, formatNaira } from '@/lib/format';
import { useAddToCart } from '@/hooks/useCart';
import { useUndoableRemove } from '@/hooks/useUndoableRemove';
import { Seo } from '@/components/layout/Seo';
import { PrefetchLink } from '@/components/layout/PrefetchLink';
import { Button, EmptyState, IconButton, Skeleton } from '@/components/ui';
import { GarmentSketch } from '@/components/configurator/GarmentSketch';
import { FabricSwatch } from '@/components/tryon/FabricSwatch';
import s from './shop.module.scss';

function DesignCard({ design, onDelete }) {
  const add = useAddToCart();
  const edit = design.style ? `/customise/${design.style.slug}?design=${design.id}` : null;
  return (
    <li className={s.design}>
      <PrefetchLink to={edit || '#'} className={s.designArt} aria-label={`Open ${design.name} in the designer`} aria-disabled={!design.available || undefined} tabIndex={design.available ? undefined : -1}>
        <GarmentSketch category={design.style?.category} fabric={design.fabric} selections={design.selections} monogram={design.monogram} title={design.name} />
      </PrefetchLink>
      <div className={s.designBody}>
        <div className={s.designTop}>
          <h2 className={s.designName}>{design.name}</h2>
          <IconButton label={`Delete ${design.name}`} onClick={() => onDelete(design)}>
            <Trash2 size={16} />
          </IconButton>
        </div>
        {design.fabric && (
          <p className={s.cardMeta}>
            <FabricSwatch fabric={design.fabric} size={14} /> {design.fabric.name}
          </p>
        )}
        <p className={s.cardMeta}>
          {design.available ? formatNaira(design.price) : 'This style has been retired'} · saved {formatDate(design.updatedAt, { day: 'numeric', month: 'short' })}
        </p>
        {design.available && (
          <div className={s.cardActions}>
            <Button
              size="sm"
              iconLeft={<ShoppingBag size={14} />}
              loading={add.isPending}
              onClick={() => add.mutate({ style: design.style.id, fabric: design.fabric?.id, selections: design.selections, monogram: design.monogram || undefined, qty: 1 })}
            >
              Add to bag
            </Button>
            <Button size="sm" variant="ghost" iconLeft={<Pencil size={14} />} to={edit}>
              Edit
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

export default function SavedDesignsPage() {
  const { data: designs = [], isLoading } = useQuery({ queryKey: qk.designs, queryFn: designsApi.list });
  const remove = useUndoableRemove({
    queryKey: qk.designs,
    filter: (list, id) => list.filter((d) => d.id !== id),
    request: (id) => designsApi.remove(id),
  });

  return (
    <>
      <Seo title="Saved designs" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Saved designs</p>
          <h1 className={s.title}>Your designs</h1>
          <p className={s.intro}>Looks you’ve put together in the designer. Prices update with today’s fabric and finishing costs.</p>
        </div>
      </header>
      {isLoading ? (
        <ul className={s.designs}>
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton height={340} radius={12} />
            </li>
          ))}
        </ul>
      ) : designs.length === 0 ? (
        <EmptyState
          icon={<Scissors />}
          title="No saved designs yet"
          description="Open any style in the designer, choose your fabric, neckline and embroidery, and tap “Save design” to keep it here."
          action={<Button to="/collections">Find a style</Button>}
        />
      ) : (
        <ul className={s.designs}>
          {designs.map((d) => (
            <DesignCard key={d.id} design={d} onDelete={(x) => remove(x.id, `“${x.name}” deleted`)} />
          ))}
        </ul>
      )}
    </>
  );
}
