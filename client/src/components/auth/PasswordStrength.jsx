import s from './forms.module.scss';

const score = (pw = '') => {
  let n = 0;
  if (pw.length >= 8) n++;
  if (pw.length >= 12) n++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) n++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) n++;
  return Math.min(n, 4);
};
const LABELS = ['', 'Weak', 'Okay', 'Good', 'Strong'];

export function PasswordStrength({ value }) {
  if (!value) return null;
  const n = score(value);
  return (
    <div className={s.strength} aria-live="polite">
      <span className={`${s.bars} ${s[`s${n}`] || ''}`} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
      <span>{LABELS[n] || 'Too short'}</span>
    </div>
  );
}
