/**
 * Measurement metadata shared by the wizard (labels, hints, diagrams) and the
 * server (range checks). Ranges are in centimetres and deliberately wide: they
 * catch typos ("1000" for chest, inches typed in a cm field), not unusual bodies.
 */
import { MEASUREMENT_FIELDS } from './constants.js';

export const CM_PER_INCH = 2.54;

export const MEASUREMENT_META = {
  neck: { label: 'Neck', min: 22, max: 65, hint: 'Around the base of the neck, where a collar sits. Keep one finger under the tape.' },
  chest: { label: 'Chest', min: 45, max: 190, hint: 'Around the fullest part of the chest, under the arms. Breathe normally.' },
  waist: { label: 'Waist', min: 40, max: 190, hint: 'Around your natural waist, just above the navel. Don’t hold your breath in.' },
  hips: { label: 'Hips', min: 45, max: 200, hint: 'Around the widest part of the seat, feet together.' },
  shoulder: { label: 'Shoulder', min: 22, max: 70, hint: 'Across the back, from the edge of one shoulder bone to the other.' },
  sleeve: { label: 'Sleeve', min: 20, max: 90, hint: 'From the shoulder edge, down the outside of a slightly bent arm, to the wrist bone.' },
  bicep: { label: 'Arm (bicep)', min: 14, max: 65, hint: 'Around the fullest part of the upper arm, relaxed.' },
  wrist: { label: 'Wrist', min: 9, max: 30, hint: 'Around the wrist bone, where a cuff closes.' },
  shirtLength: { label: 'Shirt length', min: 35, max: 115, hint: 'From the top of the shoulder by the neck, down the front, to where the shirt should end.' },
  kaftanLength: { label: 'Kaftan length', min: 55, max: 175, hint: 'From the top of the shoulder by the neck to where the kaftan should fall, usually mid-calf to ankle.' },
  agbadaLength: { label: 'Agbada / riga length', min: 70, max: 185, hint: 'From the top of the shoulder to where the outer robe should fall.' },
  trouserLength: { label: 'Trouser length', min: 45, max: 130, hint: 'From the waistband, down the outside of the leg, to the ankle bone or the floor.' },
  inseam: { label: 'Inseam', min: 35, max: 105, hint: 'From the top of the inner thigh down to the ankle bone.' },
  thigh: { label: 'Thigh', min: 28, max: 95, hint: 'Around the fullest part of the thigh, just below the seat.' },
  knee: { label: 'Knee', min: 22, max: 65, hint: 'Around the knee, standing straight.' },
  ankle: { label: 'Trouser opening', min: 14, max: 55, hint: 'How wide you like the trouser at the ankle: measure around the ankle and add ease.' },
  capSize: { label: 'Head (cap size)', min: 44, max: 66, hint: 'Around the head, just above the ears and across the forehead, where a cap sits.' },
};

/** The questions the wizard asks, grouped one or two to a screen. Women's chest is "Bust". */
export const MEASUREMENT_STEPS = [
  ['neck', 'shoulder'],
  ['chest', 'waist'],
  ['hips'],
  ['sleeve', 'bicep'],
  ['wrist'],
  ['shirtLength', 'kaftanLength'],
  ['agbadaLength'],
  ['trouserLength', 'inseam'],
  ['thigh', 'knee'],
  ['ankle', 'capSize'],
];

export const fieldLabel = (field, gender) =>
  field === 'chest' && ['women', 'girls'].includes(gender) ? 'Bust' : MEASUREMENT_META[field]?.label || field;

export const toCm = (value, unit) => (unit === 'in' ? value * CM_PER_INCH : value);
export const fromCm = (value, unit) => (unit === 'in' ? value / CM_PER_INCH : value);

/** Rounds to what a tape shows: 0.5 cm, or ¼ inch. */
export const roundForUnit = (value, unit) => (unit === 'in' ? Math.round(value * 4) / 4 : Math.round(value * 2) / 2);

/** Converts every value in a profile between units. */
export function convertValues(values = {}, from, to) {
  if (from === to) return { ...values };
  const out = {};
  for (const [k, v] of Object.entries(values)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = roundForUnit(fromCm(toCm(v, from), to), to);
  }
  return out;
}

/** Hard error for one value, or null. Used for field-level validation. */
export function rangeError(field, value, unit = 'cm') {
  const meta = MEASUREMENT_META[field];
  if (!meta || value === undefined || value === null || value === '') return null;
  if (!Number.isFinite(value) || value <= 0) return 'Enter a number above 0';
  const cm = toCm(value, unit);
  if (cm >= meta.min && cm <= meta.max) return null;
  const lo = roundForUnit(fromCm(meta.min, unit), unit);
  const hi = roundForUnit(fromCm(meta.max, unit), unit);
  return `That looks ${cm < meta.min ? 'too small' : 'too big'}. A ${meta.label.toLowerCase()} is usually ${lo}–${hi} ${unit}.`;
}

/**
 * Soft warnings: combinations that are possible but usually mean a slip of the
 * tape. They never block saving.
 */
export function measurementWarnings(values = {}, unit = 'cm') {
  const v = (k) => (typeof values[k] === 'number' ? toCm(values[k], unit) : null);
  const out = [];
  const warn = (field, message) => out.push({ field, message });

  const chest = v('chest'), waist = v('waist'), hips = v('hips');
  if (chest && waist && waist > chest * 1.2) warn('waist', 'Your waist is quite a bit bigger than your chest. That happens, but please measure both again to be sure.');
  if (chest && waist && waist < chest * 0.55) warn('waist', 'Your waist is much smaller than your chest. Check the tape was level and not pulled tight.');
  if (v('neck') && chest && v('neck') > chest * 0.6) warn('neck', 'Your neck measurement looks large next to your chest. Did you measure around the base of the neck?');
  if (v('wrist') && v('bicep') && v('wrist') >= v('bicep')) warn('wrist', 'Your wrist is bigger than your upper arm, which is unusual. Please check both.');
  if (v('knee') && v('thigh') && v('knee') >= v('thigh')) warn('knee', 'Your knee is bigger than your thigh, which is unusual. Please check both.');
  if (v('inseam') && v('trouserLength') && v('inseam') >= v('trouserLength')) warn('inseam', 'The inseam should be shorter than the full trouser length (which starts at the waist).');
  if (v('shirtLength') && v('kaftanLength') && v('kaftanLength') <= v('shirtLength')) warn('kaftanLength', 'Your kaftan length is shorter than your shirt length. Kaftans usually fall well below the knee.');
  if (hips && waist && hips < waist * 0.75) warn('hips', 'Your hips are much smaller than your waist. Measure around the widest part of the seat.');

  // Units: many people measure in inches and type into a cm form, or the reverse.
  const raw = values.chest ?? values.waist;
  if (typeof raw === 'number') {
    if (unit === 'cm' && raw < 45) out.unshift({ field: 'unit', message: 'These numbers look like inches. Switch the unit to inches?' });
    if (unit === 'in' && raw > 75) out.unshift({ field: 'unit', message: 'These numbers look like centimetres. Switch the unit to cm?' });
  }
  return out;
}

/** How complete a profile is, 0–1, counting only the fields the wizard asks for. */
export function profileCompleteness(values = {}) {
  const filled = MEASUREMENT_FIELDS.filter((f) => typeof values[f] === 'number').length;
  return filled / MEASUREMENT_FIELDS.length;
}
