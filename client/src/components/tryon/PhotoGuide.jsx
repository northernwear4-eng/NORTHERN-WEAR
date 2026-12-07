import clsx from 'clsx';
import { Check, X } from 'lucide-react';
import s from './studio.module.scss';

/* Tiny line drawings: clearer than words for "head to feet". */
const Figure = ({ crop, two, baggy }) => (
  <svg viewBox="0 0 60 90" className={s.figure} aria-hidden="true">
    <rect x="1" y="1" width="58" height="88" rx="6" className={s.figureFrame} />
    <g className={s.figureBody} transform={crop ? 'translate(0 22) scale(1.35) translate(-8 0)' : two ? 'translate(-11 0)' : undefined}>
      <circle cx="30" cy="16" r="6" />
      <path d={baggy ? 'M17 26h26l5 34H12z' : 'M22 26h16l3 30H19z'} />
      <path d="M24 56l-2 26M36 56l2 26" />
      <path d="M22 28l-6 22M38 28l6 22" />
    </g>
    {two && (
      <g className={s.figureBody} transform="translate(11 0)">
        <circle cx="30" cy="16" r="6" />
        <path d="M22 26h16l3 30H19z" />
        <path d="M24 56l-2 26M36 56l2 26" />
      </g>
    )}
  </svg>
);

const ITEMS = [
  { ok: true, label: 'Head to feet, facing the camera', fig: <Figure /> },
  { ok: false, label: 'Cropped or a close selfie', fig: <Figure crop /> },
  { ok: false, label: 'Other people in the shot', fig: <Figure two /> },
  { ok: false, label: 'Heavy coats or wide robes', fig: <Figure baggy /> },
];

export function PhotoGuide({ compact, highlight }) {
  return (
    <section className={clsx(s.guide, compact && s.guideCompact, highlight && s.guideHighlight)} aria-labelledby="photo-guide-title">
      <h3 id="photo-guide-title" className={s.guideTitle}>
        What makes a good try-on photo
      </h3>
      <ul className={s.guideGrid}>
        {ITEMS.map((it) => (
          <li key={it.label} className={s.guideItem}>
            {it.fig}
            <span className={clsx(s.guideMark, it.ok ? s.markOk : s.markBad)}>{it.ok ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}</span>
            <span className={s.guideLabel}>
              <span className="visually-hidden">{it.ok ? 'Do: ' : "Don't: "}</span>
              {it.label}
            </span>
          </li>
        ))}
      </ul>
      {!compact && <p className={s.guideTip}>Good light and a plain wall help. Fitted everyday clothes work best: we dress you over them.</p>}
    </section>
  );
}
