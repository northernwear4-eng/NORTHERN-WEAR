import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, CalendarClock, Pencil, Plus, Ruler, Star, Trash2 } from 'lucide-react';
import { fieldLabel, profileCompleteness } from '@northwear/shared/measurements';
import { measurementsApi, qk } from '@/lib/endpoints';
import { formatDate } from '@/lib/format';
import { useUndoableRemove } from '@/hooks/useUndoableRemove';
import { Seo } from '@/components/layout/Seo';
import { Badge, Button, EmptyState, Skeleton } from '@/components/ui';
import s from './shop.module.scss';

const PREVIEW = ['chest', 'waist', 'shoulder', 'sleeve', 'kaftanLength', 'trouserLength'];

function ProfileCard({ profile, onDefault, onDelete }) {
  const pct = Math.round(profileCompleteness(profile.values) * 100);
  const unit = profile.unit === 'in' ? 'in' : 'cm';
  return (
    <li className={s.card}>
      <div className={s.cardHead}>
        <div>
          <h2 className={s.cardTitle}>
            {profile.label} {profile.isDefault && <Badge tone="accent">Default</Badge>}
          </h2>
          <p className={s.cardMeta}>
            {profile.gender === 'women' ? 'Women’s' : 'Men’s'} · {unit === 'in' ? 'inches' : 'centimetres'} · updated {formatDate(profile.updatedAt, { day: 'numeric', month: 'short', year: 'numeric' })}
            {profile.source === 'in_person' && ' · taken at the workshop'}
          </p>
        </div>
        <div className={s.meter} aria-label={`${pct}% complete`}>
          <span style={{ width: `${pct}%` }} />
          <small>{pct}%</small>
        </div>
      </div>
      <dl className={s.values}>
        {PREVIEW.map((f) => (
          <div key={f}>
            <dt>{fieldLabel(f, profile.gender)}</dt>
            <dd>{typeof profile.values[f] === 'number' ? `${profile.values[f]} ${unit}` : '—'}</dd>
          </div>
        ))}
      </dl>
      {profile.warnings?.length > 0 && (
        <p className={s.warn}>
          <AlertTriangle size={15} aria-hidden="true" /> {profile.warnings[0].message} Your tailor will double-check before cutting.
        </p>
      )}
      <div className={s.cardActions}>
        <Button size="sm" variant="secondary" iconLeft={<Pencil size={14} />} to={`/account/measurements/${profile.id}`}>
          Edit
        </Button>
        {!profile.isDefault && (
          <Button size="sm" variant="ghost" iconLeft={<Star size={14} />} onClick={() => onDefault(profile)}>
            Make default
          </Button>
        )}
        <Button size="sm" variant="ghost" iconLeft={<Trash2 size={14} />} onClick={() => onDelete(profile)} aria-label={`Delete ${profile.label}`}>
          Delete
        </Button>
      </div>
    </li>
  );
}

export default function MeasurementsPage() {
  const qc = useQueryClient();
  const { data: profiles = [], isLoading } = useQuery({ queryKey: qk.measurements, queryFn: measurementsApi.list });

  const makeDefault = useMutation({
    mutationFn: (p) => measurementsApi.setDefault(p.id),
    onMutate: async (p) => {
      await qc.cancelQueries({ queryKey: qk.measurements });
      const prev = qc.getQueryData(qk.measurements);
      qc.setQueryData(qk.measurements, (list = []) => list.map((x) => ({ ...x, isDefault: x.id === p.id })).sort((a, b) => b.isDefault - a.isDefault));
      return { prev };
    },
    onError: (err, _p, ctx) => {
      qc.setQueryData(qk.measurements, ctx.prev);
      toast.error(err.message);
    },
    onSuccess: (list, p) => {
      if (Array.isArray(list)) qc.setQueryData(qk.measurements, list);
      toast.success(`“${p.label}” is now your default`);
    },
  });

  const remove = useUndoableRemove({
    queryKey: qk.measurements,
    filter: (list, id) => list.filter((p) => p.id !== id),
    request: (id) => measurementsApi.remove(id),
    onDone: () => qc.invalidateQueries({ queryKey: qk.checkout }),
  });

  return (
    <>
      <Seo title="Measurements" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Measurements</p>
          <h1 className={s.title}>Your measurement profiles</h1>
          <p className={s.intro}>Keep one for yourself and one for anyone you order for. Orders keep a copy, so editing a profile never changes a garment already being made.</p>
        </div>
        {profiles.length > 0 && (
          <Button iconLeft={<Plus size={16} />} to="/account/measurements/new">
            New profile
          </Button>
        )}
      </header>

      {isLoading ? (
        <ul className={s.cards}>
          {[0, 1].map((i) => (
            <li key={i}>
              <Skeleton height={220} radius={12} />
            </li>
          ))}
        </ul>
      ) : profiles.length === 0 ? (
        <EmptyState
          icon={<Ruler />}
          title="No measurements yet"
          description="Measure yourself with our step-by-step guide (about 10 minutes, a tape measure and a friend help), or let us measure you at the workshop."
          action={
            <div className={s.actionsRow}>
              <Button to="/account/measurements/new">Measure myself</Button>
              <Button variant="secondary" iconLeft={<CalendarClock size={16} />} to="/book?type=measurement">
                Book a measurement visit
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <ul className={s.cards}>
            {profiles.map((p) => (
              <ProfileCard key={p.id} profile={p} onDefault={(x) => makeDefault.mutate(x)} onDelete={(x) => remove(x.id, `“${x.label}” deleted`)} />
            ))}
          </ul>
          <p className={s.footNote}>
            <CalendarClock size={15} aria-hidden="true" /> Prefer a professional fit? <Button variant="link" size="sm" to="/book?type=measurement">Book a measurement visit</Button> and we’ll save the profile for you.
          </p>
        </>
      )}
    </>
  );
}
