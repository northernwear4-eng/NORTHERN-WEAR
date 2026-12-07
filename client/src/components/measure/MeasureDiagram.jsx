import clsx from 'clsx';
import s from './MeasureDiagram.module.scss';

/**
 * A figure with the tape drawn where it goes. The tape draws itself, holds,
 * and fades on a 10-second loop (a still line when reduced motion is on).
 */
const ring = (cx, cy, rx, ry, rot = 0) => ({ kind: 'ellipse', cx, cy, rx, ry, rot });
const line = (d) => ({ kind: 'path', d });

const TAPES = {
  neck: ring(100, 61, 11, 3.2),
  chest: ring(100, 100, 35, 5.5),
  waist: ring(100, 142, 28, 4.5),
  hips: ring(100, 180, 33, 5.5),
  shoulder: line('M63,76 Q100,66 137,76'),
  sleeve: line('M138,76 Q150,120 153,188'),
  bicep: ring(146, 106, 8.5, 3, 12),
  wrist: ring(153, 187, 6.5, 2.4, 6),
  shirtLength: line('M108,64 L108,196'),
  kaftanLength: line('M108,64 L108,286'),
  agbadaLength: line('M108,64 L108,306'),
  trouserLength: line('M129,148 L125,318'),
  inseam: line('M102,200 L108,318'),
  thigh: ring(115, 212, 13, 3.4),
  knee: ring(113, 260, 10, 3),
  ankle: ring(112, 314, 8, 2.6),
  capSize: ring(100, 28, 20, 5.5),
};

export function MeasureDiagram({ field, className, label }) {
  const tape = TAPES[field];
  return (
    <svg viewBox="0 0 200 340" className={clsx(s.svg, className)} role="img" aria-label={label || `Where to measure: ${field}`}>
      {/* the figure */}
      <g className={s.figure}>
        <circle cx="100" cy="34" r="18" />
        <path d="M92,52 L92,62 Q78,66 64,72 Q54,76 52,90 L46,190 M108,52 L108,62 Q122,66 136,72 Q146,76 148,90 L154,190" />
        <path d="M64,74 Q66,120 72,150 Q68,170 70,188 L80,320 M136,74 Q134,120 128,150 Q132,170 130,188 L120,320" />
        <path d="M70,188 Q100,198 130,188 M100,198 L100,204 M100,204 L94,320 M100,204 L106,320" />
        <path d="M46,190 q-2,8 2,12 M154,190 q2,8 -2,12" />
        <path d="M78,320 h-8 M122,320 h8" />
      </g>
      {tape && (
        <g className={s.tape}>
          {tape.kind === 'ellipse' ? (
            <>
              <ellipse cx={tape.cx} cy={tape.cy} rx={tape.rx} ry={tape.ry} transform={`rotate(${tape.rot} ${tape.cx} ${tape.cy})`} pathLength="100" className={s.draw} />
              <ellipse cx={tape.cx} cy={tape.cy} rx={tape.rx} ry={tape.ry} transform={`rotate(${tape.rot} ${tape.cx} ${tape.cy})`} className={s.ticks} />
            </>
          ) : (
            <>
              <path d={tape.d} pathLength="100" className={s.draw} />
              <path d={tape.d} className={s.ticks} />
            </>
          )}
        </g>
      )}
    </svg>
  );
}
