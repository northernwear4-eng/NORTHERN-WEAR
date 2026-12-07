import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, m as motion } from 'framer-motion';
import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { toast } from 'sonner';
import { MEASUREMENT_FIELDS } from '@northwear/shared/constants';
import { MEASUREMENT_META, MEASUREMENT_STEPS, fieldLabel, rangeError, measurementWarnings, convertValues } from '@northwear/shared/measurements';
import { measurementsApi, qk } from '@/lib/endpoints';
import { usePersistentDraft } from '@/hooks/usePersistentDraft';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/Checkbox';
import { RadioCards } from '@/components/ui/RadioCards';
import { ResumeBanner } from '@/components/commerce/ResumeBanner';
import { MeasureDiagram } from './MeasureDiagram';
import s from './MeasurementWizard.module.scss';

const GENDER_OPTIONS = [
  { value: 'men', label: 'Man' },
  { value: 'women', label: 'Woman' },
  { value: 'boys', label: 'Boy' },
  { value: 'girls', label: 'Girl' },
];

const blank = (initial) => ({
  label: initial?.label || '',
  gender: initial?.gender || 'men',
  unit: initial?.unit || 'cm',
  values: { ...(initial?.values || {}) },
  notes: initial?.notes || '',
  isDefault: !!initial?.isDefault,
});

/** Typed text → number or undefined (accepts "38,5" too). */
const num = (raw) => {
  if (raw === '' || raw === null || raw === undefined) return undefined;
  const n = Number(String(raw).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

function UnitToggle({ unit, onChange }) {
  return (
    <div className={s.units} role="group" aria-label="Units">
      {['cm', 'in'].map((u) => (
        <button key={u} type="button" aria-pressed={unit === u} onClick={() => onChange(u)}>
          {u === 'cm' ? 'cm' : 'inches'}
        </button>
      ))}
    </div>
  );
}

function FieldInput({ field, form, setValue, errors, setErrors, autoFocus }) {
  const [text, setText] = useState(form.values[field] ?? '');
  useEffect(() => setText(form.values[field] ?? ''), [form.values, field]);
  const commit = () => {
    const v = num(text);
    setValue(field, Number.isNaN(v) ? undefined : v);
    setErrors((e) => ({ ...e, [field]: Number.isNaN(v) ? 'Enter a number, like 38 or 38.5' : rangeError(field, v, form.unit) }));
  };
  return (
    <Input
      label={fieldLabel(field, form.gender)}
      inputMode="decimal"
      autoComplete="off"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (errors[field]) setErrors((er) => ({ ...er, [field]: null }));
      }}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      suffix={form.unit === 'cm' ? 'cm' : 'in'}
      error={errors[field]}
      autoFocus={autoFocus}
      className={s.input}
    />
  );
}

/**
 * Guided measuring: one or two measurements per screen, each with a diagram,
 * in cm or inches, with gentle checks for numbers that look like a slip.
 * Everything autosaves, so a refresh or a phone call never loses progress.
 */
export function MeasurementWizard({ initial, draftKey = 'measurements:new', onSaved, onCancel, embedded }) {
  const reduced = usePrefersReducedMotion();
  const qc = useQueryClient();
  const draft = usePersistentDraft(draftKey);
  const [form, setForm] = useState(() => blank(initial));
  const [screen, setScreen] = useState(0);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [offerResume, setOfferResume] = useState(false);
  const top = useRef(null);

  const screens = useMemo(() => ['about', ...MEASUREMENT_STEPS.map((fields) => fields), 'review'], []);
  const total = screens.length;
  const current = screens[screen];
  const warnings = measurementWarnings(form.values, form.unit);
  const filled = MEASUREMENT_FIELDS.filter((f) => typeof form.values[f] === 'number').length;

  useEffect(() => {
    if (draft.ready && draft.saved?.data && !initial) setOfferResume(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.ready]);
  useEffect(() => {
    if (touched) draft.save({ form, screen });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, screen, touched]);

  const patch = (p) => {
    setTouched(true);
    setOfferResume(false);
    setForm((f) => ({ ...f, ...p }));
  };
  const setValue = (field, v) => patch({ values: { ...form.values, [field]: v } });
  const switchUnit = (unit, convert = true) => {
    if (unit === form.unit) return;
    patch({ unit, values: convert ? convertValues(form.values, form.unit, unit) : form.values });
    setErrors({});
  };

  const go = (i) => {
    setScreen(i);
    setTouched(true);
    top.current?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  };
  const next = () => {
    if (current === 'about' && !form.label.trim()) {
      setErrors((e) => ({ ...e, label: 'Give this profile a name, like “Me” or “Abba”' }));
      return;
    }
    if (Array.isArray(current) && current.some((f) => errors[f])) return;
    go(Math.min(total - 1, screen + 1));
  };

  const save = useMutation({
    mutationFn: () => {
      const body = { label: form.label.trim(), gender: form.gender, unit: form.unit, values: form.values, notes: form.notes || undefined, isDefault: form.isDefault };
      return initial?.id ? measurementsApi.update(initial.id, body) : measurementsApi.create(body);
    },
    onSuccess: (profile) => {
      draft.clear();
      qc.invalidateQueries({ queryKey: qk.measurements });
      qc.invalidateQueries({ queryKey: qk.checkout });
      toast.success(initial?.id ? 'Measurements updated' : `“${profile.label}” saved`, { description: 'You can use it on any order.' });
      onSaved?.(profile);
    },
    onError: (err) => {
      const fieldErrs = {};
      Object.entries(err.fields || {}).forEach(([k, v]) => (fieldErrs[k.replace(/^values\./, '')] = v));
      setErrors(fieldErrs);
      toast.error(err.message);
    },
  });

  const progress = Math.round((screen / (total - 1)) * 100);

  return (
    <div className={clsx(s.wizard, embedded && s.embedded)} ref={top}>
      {offerResume && (
        <ResumeBanner
          savedAt={draft.saved?.savedAt}
          onResume={() => {
            setForm(draft.saved.data.form);
            setScreen(draft.saved.data.screen || 0);
            setOfferResume(false);
            setTouched(true);
          }}
          onDiscard={() => {
            draft.clear();
            setOfferResume(false);
          }}
        >
          You started a measurement profile{draft.saved?.data?.form?.label ? ` for “${draft.saved.data.form.label}”` : ''}.
        </ResumeBanner>
      )}

      <div className={s.top}>
        <div className={s.progress} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label="Progress">
          <span style={{ width: `${Math.max(progress, 4)}%` }} />
        </div>
        <div className={s.topRow}>
          <span className={s.count}>{current === 'about' ? 'Getting started' : current === 'review' ? 'Check and save' : `${screen} of ${total - 2}`}</span>
          <UnitToggle unit={form.unit} onChange={(u) => switchUnit(u)} />
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={screen}
          initial={reduced ? false : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: -16 }}
          transition={{ duration: 0.2 }}
          className={s.screen}
        >
          {current === 'about' && (
            <div className={s.about}>
              <h2 className={s.heading}>Who are we measuring?</h2>
              <p className={s.lead}>
                You’ll need a soft tape measure and about ten minutes. Wear light clothes, stand relaxed, and if you can, ask someone to hold the tape. Skip anything you don’t need. Your tailor checks every number before cutting.
              </p>
              <Input
                label="Profile name"
                placeholder="Me, Abba, Hajiya…"
                value={form.label}
                maxLength={40}
                onChange={(e) => {
                  patch({ label: e.target.value });
                  if (errors.label) setErrors((er) => ({ ...er, label: null }));
                }}
                error={errors.label}
                autoFocus={!embedded}
              />
              <RadioCards name="gender" legend="This profile is for a" columns={4} size="sm" value={form.gender} onChange={(g) => patch({ gender: g })} options={GENDER_OPTIONS} />
            </div>
          )}

          {Array.isArray(current) && (
            <div className={s.measure}>
              <div className={s.diagrams}>
                {current.map((f) => (
                  <figure key={f} className={s.figure}>
                    <MeasureDiagram field={f} label={`How to measure ${fieldLabel(f, form.gender).toLowerCase()}`} />
                    {current.length > 1 && <figcaption>{fieldLabel(f, form.gender)}</figcaption>}
                  </figure>
                ))}
              </div>
              <div className={s.fields}>
                {current.map((f, i) => (
                  <div key={f} className={s.field}>
                    <FieldInput field={f} form={form} setValue={setValue} errors={errors} setErrors={setErrors} autoFocus={i === 0 && !embedded} />
                    <p className={s.hint}>{MEASUREMENT_META[f].hint}</p>
                    {warnings
                      .filter((w) => w.field === f)
                      .map((w) => (
                        <p key={w.message} className={s.warn} role="status">
                          <AlertTriangle size={14} aria-hidden="true" /> {w.message}
                        </p>
                      ))}
                  </div>
                ))}
                {warnings.some((w) => w.field === 'unit') && (
                  <div className={s.unitWarn} role="status">
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>{warnings.find((w) => w.field === 'unit').message}</span>
                    <Button size="sm" variant="secondary" onClick={() => switchUnit(form.unit === 'cm' ? 'in' : 'cm', false)}>
                      Yes, they’re {form.unit === 'cm' ? 'inches' : 'centimetres'}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {current === 'review' && (
            <div className={s.review}>
              <h2 className={s.heading}>Check {form.label ? `${form.label}’s` : 'your'} measurements</h2>
              <p className={s.lead}>
                {filled} of {MEASUREMENT_FIELDS.length} measurements. Tap any number to change it.
              </p>
              {warnings.length > 0 && (
                <ul className={s.warnList}>
                  {warnings.map((w) => (
                    <li key={w.message}>
                      <AlertTriangle size={14} aria-hidden="true" /> {w.message}
                    </li>
                  ))}
                </ul>
              )}
              <div className={s.reviewGrid}>
                {MEASUREMENT_FIELDS.map((f) => (
                  <FieldInput key={f} field={f} form={form} setValue={setValue} errors={errors} setErrors={setErrors} />
                ))}
              </div>
              <Input label="Notes for your tailor" optional value={form.notes} maxLength={1000} onChange={(e) => patch({ notes: e.target.value })} placeholder="I like my kaftans a little loose at the chest." />
              <Checkbox label="Use this profile by default" checked={form.isDefault} onChange={(e) => patch({ isDefault: e.target.checked })} />
              {errors.values && <p className={s.warn}>{errors.values}</p>}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className={s.nav}>
        {screen > 0 ? (
          <Button variant="ghost" iconLeft={<ArrowLeft size={16} />} onClick={() => go(screen - 1)}>
            Back
          </Button>
        ) : onCancel ? (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <span />
        )}
        <div className={s.navRight}>
          {Array.isArray(current) && current.every((f) => form.values[f] === undefined) && (
            <Button variant="link" onClick={() => go(screen + 1)}>
              Skip
            </Button>
          )}
          {current === 'review' ? (
            <Button size="lg" iconLeft={<Check size={16} />} loading={save.isPending} disabled={filled === 0} onClick={() => save.mutate()}>
              Save measurements
            </Button>
          ) : (
            <Button size="lg" iconRight={<ArrowRight size={16} />} onClick={next}>
              {screen === total - 2 ? 'Review' : 'Next'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
