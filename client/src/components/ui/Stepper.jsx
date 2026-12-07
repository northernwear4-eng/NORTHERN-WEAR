import clsx from 'clsx';
import { Check } from 'lucide-react';
import s from './Stepper.module.scss';

/**
 * Progress through a multi-step flow.
 *   steps: [{ id, label }]   current: index   onStepClick(i): jump back to a completed step
 * Desktop shows every step; mobile collapses to "Step 2 of 4" with a bar.
 */
export function Stepper({ steps, current, onStepClick, className }) {
  const pct = steps.length > 1 ? (current / (steps.length - 1)) * 100 : 100;
  return (
    <nav className={clsx(s.stepper, className)} aria-label="Progress">
      <div className={s.mobile}>
        <div className={s.mobileText}>
          <span className={s.count}>
            Step {current + 1} of {steps.length}
          </span>
          <span className={s.current}>{steps[current]?.label}</span>
        </div>
        <div className={s.bar} role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={current + 1} aria-label="Steps completed">
          <span style={{ width: `${Math.max(pct, 6)}%` }} />
        </div>
      </div>

      <ol className={s.list}>
        {steps.map((step, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'todo';
          const clickable = onStepClick && i < current;
          const Inner = clickable ? 'button' : 'span';
          return (
            <li key={step.id} className={clsx(s.item, s[state])} aria-current={state === 'current' ? 'step' : undefined}>
              <Inner className={s.step} {...(clickable ? { type: 'button', onClick: () => onStepClick(i) } : {})}>
                <span className={s.dot}>{state === 'done' ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : i + 1}</span>
                <span className={s.label}>
                  {step.label}
                  {state === 'done' && <span className="visually-hidden"> (completed)</span>}
                </span>
              </Inner>
              {i < steps.length - 1 && <span className={s.line} aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
