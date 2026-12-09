/**
 * "Bring your own fabric" in the configurator's fabric step: a card in the same
 * radio group as our fabrics, and, once chosen, what we need to know about the
 * cloth. The price drops to the making charge (sewingFor), so the card says so.
 */
import clsx from 'clsx';
import { Scissors } from 'lucide-react';
import { OWN_FABRIC_HANDOVER_LABELS } from '@northwear/shared/constants';
import { sewingFor } from '@northwear/shared/pricing';
import { ownFabricInput } from '@northwear/shared/schemas';
import { formatNaira } from '@/lib/format';
import { useSite } from '@/hooks/useSite';
import { Input, RadioCards, Textarea } from '@/components/ui';
import s from './OwnFabric.module.scss';

export const EMPTY_OWN_FABRIC = { description: '', yards: '', handover: 'dropoff' };

/** Field errors for the own-fabric form, keyed by field (empty when it's fine). */
export function ownFabricErrors(value) {
  const r = ownFabricInput.safeParse({ ...value, yards: value?.yards === '' ? undefined : value?.yards });
  if (r.success) return {};
  return Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message]));
}

/** The body the API takes: yards left out when blank. */
export const ownFabricBody = (v) => (v ? { description: v.description.trim(), handover: v.handover, ...(v.yards !== '' && v.yards != null ? { yards: Number(v.yards) } : {}) } : undefined);

export function OwnFabricChoice({ style, value, selected, onSelect, onChange, errors = {} }) {
  const site = useSite();
  const offer = sewingFor(style);
  if (!offer) {
    return <p className={s.notOffered}>Have your own cloth? This style is made only in our fabrics online. Message us and we’ll talk it through.</p>;
  }
  const yards = offer.yards ? `${offer.yards[0]}–${offer.yards[1]} yards` : null;
  const set = (patch) => onChange({ ...value, ...patch });

  return (
    <div className={clsx(s.wrap, selected && s.open)}>
      <label className={clsx(s.card, selected && s.on)}>
        <input type="radio" name="fabric" value="own" checked={selected} onChange={onSelect} className="visually-hidden" />
        <span className={s.icon} aria-hidden="true">
          <Scissors size={20} />
        </span>
        <span className={s.text}>
          <span className={s.title}>Bring your own fabric</span>
          <span className={s.sub}>
            We make it from your cloth. You pay for the making: {formatNaira(offer.price)}
            {yards ? `, and it takes about ${yards}.` : '.'}
          </span>
        </span>
      </label>

      {selected && (
        <div className={s.form}>
          <Textarea
            label="Tell us about your fabric"
            rows={2}
            maxLength={300}
            value={value.description}
            onChange={(e) => set({ description: e.target.value })}
            placeholder="e.g. Navy Swiss voile with a fine stripe, a gift from my uncle"
            error={errors.description}
            required
          />
          <Input
            label="How many yards do you have?"
            type="number"
            inputMode="decimal"
            min={0.5}
            max={40}
            step={0.5}
            value={value.yards}
            onChange={(e) => set({ yards: e.target.value })}
            hint={yards ? `This style takes about ${yards}. Not sure? Leave it blank and we’ll measure it.` : 'Not sure? Leave it blank and we’ll measure it.'}
            error={errors.yards}
            optional
            className={s.yards}
          />
          <RadioCards
            name="own-fabric-handover"
            legend="How will it reach us?"
            value={value.handover}
            onChange={(v) => set({ handover: v })}
            columns={2}
            size="sm"
            error={errors.handover}
            options={[
              { value: 'dropoff', label: OWN_FABRIC_HANDOVER_LABELS.dropoff, description: `${site.addressLine || site.address?.join(', ')}, during opening hours.` },
              { value: 'courier', label: OWN_FABRIC_HANDOVER_LABELS.courier, description: 'To the workshop, with your order number on the parcel.' },
            ]}
          />
          <p className={s.note}>We start cutting once it arrives. If it isn’t right for this style, we’ll call you before a single cut.</p>
        </div>
      )}
    </div>
  );
}
