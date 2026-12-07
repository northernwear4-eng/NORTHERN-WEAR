import { useState } from 'react';
import clsx from 'clsx';
import s from './Avatar.module.scss';

const TONES = ['#1F4D3A', '#7D5F2B', '#6D1F2C', '#2B3A67', '#5B6236', '#4A3326'];
const initials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
const toneFor = (name = '') => TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];

export function Avatar({ src, name, size = 40, className }) {
  const [failed, setFailed] = useState(false);
  const showImage = src && !failed;
  return (
    <span
      className={clsx(s.avatar, className)}
      style={{ width: size, height: size, fontSize: size * 0.38, background: showImage ? undefined : toneFor(name) }}
      role="img"
      aria-label={name || 'User'}
      data-initials={showImage ? undefined : initials(name) || '·'}
    >
      {showImage && <img src={src} alt="" onError={() => setFailed(true)} />}
    </span>
  );
}
