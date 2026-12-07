import { useState } from 'react';
import clsx from 'clsx';
import { CalendarClock, Check, Clock, Plus, Ruler } from 'lucide-react';
import { MEASUREMENT_FIELDS } from '@northwear/shared/constants';
import { formatDate } from '@/lib/format';
import { Modal } from '@/components/ui/Modal';
import { MeasurementWizard } from './MeasurementWizard';
import s from './MeasurementChoice.module.scss';

const count = (p) => MEASUREMENT_FIELDS.filter((f) => typeof p.values?.[f] === 'number').length;

/**
 * How we get measurements for a garment:
 * a saved profile · a new one (wizard in a sheet) · "I'll provide later" · a visit.
 *   value: { mode: 'profile'|'later'|'visit', profile?: id }
 */
export function MeasurementChoice({ name, profiles = [], value, onChange, allowLater = true, allowVisit = true, error }) {
  const [wizard, setWizard] = useState(false);
  const pick = (v) => onChange(v);
  const option = (key, checked, body, onSelect) => (
    <label key={key} className={clsx(s.option, checked && s.on)}>
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="visually-hidden" />
      <span className={s.tick} aria-hidden="true">
        {checked && <Check size={12} strokeWidth={3} />}
      </span>
      {body}
    </label>
  );

  return (
    <fieldset className={s.choice} aria-describedby={error ? `${name}-err` : undefined}>
      <legend className="visually-hidden">Measurements</legend>
      {profiles.map((p) =>
        option(
          p.id,
          value?.mode === 'profile' && value.profile === p.id,
          <span className={s.body}>
            <span className={s.title}>
              <Ruler size={15} aria-hidden="true" /> {p.label}
              {p.isDefault && <span className={s.tag}>Default</span>}
            </span>
            <span className={s.meta}>
              {count(p)} measurements in {p.unit === 'in' ? 'inches' : 'cm'} · updated {formatDate(p.updatedAt, { day: 'numeric', month: 'short' })}
              {p.source === 'in_person' ? ' · taken at the workshop' : ''}
            </span>
          </span>,
          () => pick({ mode: 'profile', profile: p.id })
        )
      )}
      <button type="button" className={s.add} onClick={() => setWizard(true)}>
        <Plus size={16} aria-hidden="true" /> {profiles.length ? 'Measure someone new' : 'Add measurements now (about 10 minutes)'}
      </button>
      {allowVisit &&
        option(
          'visit',
          value?.mode === 'visit',
          <span className={s.body}>
            <span className={s.title}>
              <CalendarClock size={15} aria-hidden="true" /> Book a measurement visit
            </span>
            <span className={s.meta}>Come to the workshop, or we come to you in Kano. Pick a time below.</span>
          </span>,
          () => pick({ mode: 'visit' })
        )}
      {allowLater &&
        option(
          'later',
          value?.mode === 'later',
          <span className={s.body}>
            <span className={s.title}>
              <Clock size={15} aria-hidden="true" /> I’ll provide them later
            </span>
            <span className={s.meta}>We’ll hold your order and remind you by email. Cutting starts once they’re in.</span>
          </span>,
          () => pick({ mode: 'later' })
        )}
      {error && (
        <p id={`${name}-err`} className={s.error} role="alert">
          {error}
        </p>
      )}

      <Modal open={wizard} onClose={() => setWizard(false)} title="New measurements" size="lg">
        <MeasurementWizard
          embedded
          draftKey="measurements:new"
          onCancel={() => setWizard(false)}
          onSaved={(p) => {
            setWizard(false);
            pick({ mode: 'profile', profile: p.id, created: p });
          }}
        />
      </Modal>
    </fieldset>
  );
}
