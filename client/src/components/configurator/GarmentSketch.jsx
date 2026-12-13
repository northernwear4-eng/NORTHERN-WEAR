import { memo, useEffect, useId, useState } from 'react';
import { assetUrl } from '@/lib/api';
import { imageUrl } from '@/lib/media';
import { fabricTile } from '@/lib/fabricTile';
import { swatchPhoto } from '@/components/tryon/FabricSwatch';

/**
 * A tailor's flat sketch of the garment, drawn in SVG: the silhouette for the
 * style's family, filled with the chosen fabric (its close-up picture, tiled, or else
 * its colour + weave), with layers
 * for the options that change how it looks (neckline, collar, sleeves, lapels,
 * buttons, pockets, embroidery, cap, train) and the monogram.
 */

/* ── colour helpers ── */
const rgb = (hex = '#cfc6b6') => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16) || 0xcfc6b6;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  return `rgb(${Math.round(r1 + (r2 - r1) * t)} ${Math.round(g1 + (g2 - g1) * t)} ${Math.round(b1 + (b2 - b1) * t)})`;
};
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const THREAD = { gold: '#c9a24d', silver: '#c9ccd2' };
const INK = '#2b2724';

const familyOf = (category) =>
  ({ kaftan: 'robe', kids: 'robe', senator: 'senator', babban_riga: 'riga', agbada: 'riga', abaya: 'gown', gown: 'gown', bridal: 'gown', suit: 'suit', shirt: 'shirt', trouser: 'trouser', cap: 'capOnly' })[category] || 'robe';

const mirror = (pts) => pts.map(([x, y]) => [400 - x, y]);
const poly = (pts) => `M${pts.map((p) => p.join(',')).join(' L')} Z`;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/* ── fabric patterns ── */
/** Side of one photo tile, in sketch units (the garment is about 360 wide). */
const PHOTO_TILE = 120;

/**
 * The close-up photo as a seamless tile (see lib/fabricTile). undefined while it is
 * being made, null if it can't be (we then tile the photo as it is).
 */
function usePhotoTile(photo) {
  const [tile, setTile] = useState(undefined);
  useEffect(() => {
    let live = true;
    setTile(undefined);
    if (photo) fabricTile(assetUrl(imageUrl(photo, { w: 640, h: 640 }))).then((t) => live && setTile(t));
    return () => {
      live = false;
    };
  }, [photo]);
  return tile;
}

function FabricPattern({ id, hex, pattern, photo, photoTile }) {
  // A picture of the cloth, tiled at about the size a close-up covers on a real garment.
  // While the seamless tile is being made the garment shows the cloth's colour; if it
  // can't be made, the photo is tiled as it is.
  if (photo) {
    const t = PHOTO_TILE;
    const href = photoTile || (photoTile === null ? assetUrl(imageUrl(photo, { w: 360, h: 360 })) : null);
    return (
      <pattern id={id} patternUnits="userSpaceOnUse" width={t} height={t}>
        <rect width={t} height={t} fill={hex} />
        {href && <image href={href} width={t} height={t} preserveAspectRatio="xMidYMid slice" />}
      </pattern>
    );
  }
  const hi = mix(hex, '#ffffff', 0.38);
  const lo = mix(hex, '#000000', 0.28);
  const p = (pattern || 'plain').replace(/\s+/g, '-');
  const tile = (size, children) => (
    <pattern id={id} patternUnits="userSpaceOnUse" width={size} height={size}>
      <rect width={size} height={size} fill={hex} />
      {children}
    </pattern>
  );
  switch (p) {
    case 'stripe':
      return tile(10, <rect x="7" width="1.4" height="10" fill={lo} opacity="0.7" />);
    case 'check':
      return tile(16, <path d="M0 13h16M13 0v16" stroke={lo} strokeWidth="2.4" opacity="0.35" />);
    case 'damask':
      return tile(
        30,
        <g fill={hi} opacity="0.55">
          <path d="M15 4c3 4 3 7 0 11-3-4-3-7 0-11zM15 26c3-4 3-7 0-11-3 4-3 7 0 11zM4 15c4-3 7-3 11 0-4 3-7 3-11 0zM26 15c-4-3-7-3-11 0 4 3 7 3 11 0z" />
          <circle cx="0" cy="0" r="2.5" />
          <circle cx="30" cy="30" r="2.5" />
        </g>
      );
    case 'lace':
    case 'beaded-lace':
      return tile(
        12,
        <g>
          <circle cx="6" cy="6" r="3.4" fill="none" stroke={hi} strokeWidth="0.9" />
          <circle cx="0" cy="0" r="1.6" fill="none" stroke={hi} strokeWidth="0.8" />
          <circle cx="12" cy="12" r="1.6" fill="none" stroke={hi} strokeWidth="0.8" />
          {p === 'beaded-lace' && <circle cx="6" cy="6" r="0.9" fill="#fff" opacity="0.9" />}
        </g>
      );
    case 'print':
      return tile(
        26,
        <g>
          <circle cx="7" cy="8" r="5" fill={lo} opacity="0.6" />
          <circle cx="19" cy="19" r="4" fill={hi} opacity="0.7" />
          <path d="M18 4l4 3-4 3-4-3z" fill={hi} opacity="0.6" />
        </g>
      );
    case 'tie-dye':
      return (
        <pattern id={id} patternUnits="userSpaceOnUse" width="90" height="90">
          <rect width="90" height="90" fill={hex} />
          {[38, 28, 18, 8].map((r, i) => (
            <circle key={r} cx="45" cy="45" r={r} fill="none" stroke={i % 2 ? lo : hi} strokeWidth="5" opacity="0.45" />
          ))}
        </pattern>
      );
    case 'resist-dye':
      return tile(14, <path d="M0 0l14 14M14 0L0 14" stroke={hi} strokeWidth="1.6" opacity="0.6" />);
    default:
      return tile(8, null);
  }
}

/* ── silhouettes: each returns { body: [paths], details: JSX } ── */

function sleeve(shoulder, armpit, wrist, wristIn, t, side) {
  const o = lerp(shoulder, wrist, t);
  const i = lerp(armpit, wristIn, t);
  const pts = [shoulder, o, i, armpit];
  return { path: poly(side === 'r' ? mirror(pts) : pts), end: side === 'r' ? mirror([o, i]) : [o, i] };
}

function trousers(top, bottom, { style = 'straight', width = 44, front } = {}) {
  const legs = [];
  const gather = style === 'sokoto';
  for (const side of ['l', 'r']) {
    const outerTop = side === 'l' ? 200 - width - 6 : 200 + width + 6;
    const innerTop = side === 'l' ? 198 : 202;
    const taper = style === 'tapered' ? 10 : gather ? -8 : 2;
    const outerBot = side === 'l' ? outerTop + taper : outerTop - taper;
    const innerBot = side === 'l' ? innerTop - 6 - (style === 'tapered' ? -6 : gather ? 6 : 0) : innerTop + 6 + (style === 'tapered' ? -6 : gather ? 6 : 0);
    legs.push(`M${outerTop},${top} L${outerBot},${bottom} L${innerBot},${bottom} L${innerTop},${top + 40} L200,${top} Z`);
  }
  const details = (
    <g fill="none" stroke={INK} strokeWidth="1" opacity="0.55">
      {gather && [0, 1, 2].map((k) => <path key={k} d={`M${152 + k * 6},${bottom - 2} l3,-10 M${236 + k * 6},${bottom - 2} l-3,-10`} />)}
      {front === 'pleat' || front === 'double_pleat' ? <path d={`M172,${top + 2} l2,26 M228,${top + 2} l-2,26`} /> : null}
      {front === 'double_pleat' ? <path d={`M180,${top + 2} l1,18 M220,${top + 2} l-1,18`} /> : null}
      <path d={`M200,${top} V${top + 40}`} strokeDasharray="3 3" />
    </g>
  );
  return { legs, details };
}

function necklineFor(kind, { cx = 200, y = 72, w = 18, collarFill }) {
  switch (kind) {
    case 'v':
      return { cut: `M${cx - w},${y} L${cx},${y + 50} L${cx + w},${y} Z` };
    case 'mandarin':
      return {
        band: `M${cx - w - 2},${y} Q${cx},${y + 8} ${cx + w + 2},${y} L${cx + w + 2},${y - 10} Q${cx},${y - 4} ${cx - w - 2},${y - 10} Z`,
        cut: `M${cx - 6},${y + 2} L${cx},${y + 6} L${cx + 6},${y + 2} Z`,
        line: `M${cx},${y + 6} V${y + 44}`,
        collarFill,
      };
    case 'placket':
      return { cut: `M${cx - w},${y} Q${cx},${y + 22} ${cx + w},${y} Z`, placket: [cx - 6, y + 14, 12, 72] };
    case 'high':
      return { cut: `M${cx - w + 4},${y - 2} Q${cx},${y + 12} ${cx + w - 4},${y - 2} Z` };
    case 'boat':
      return { cut: `M${cx - w - 22},${y + 6} Q${cx},${y + 20} ${cx + w + 22},${y + 6} Z` };
    default:
      return { cut: `M${cx - w},${y} Q${cx},${y + 28} ${cx + w},${y} Z` };
  }
}

/** Embroidery and embellishment, drawn as stitch-like strokes in the thread colour. */
function Embroidery({ level, thread, neckY = 72, chestTo = 180, hemY, sleeveEnds = [], dense }) {
  if (!level || level === 'none') return null;
  const neck = [];
  for (let k = -4; k <= 4; k += 1) {
    const x = 200 + k * 6;
    const y = neckY + 26 - Math.abs(k) * 4.6;
    neck.push(<circle key={`n${k}`} cx={x} cy={y} r={dense ? 2.4 : 1.8} />);
  }
  const chest = [];
  if (['neck_chest', 'hand_full', 'machine', 'hand_neck', 'beading', 'stones'].includes(level)) {
    for (let y = neckY + 40; y < chestTo; y += 12) {
      chest.push(<path key={`c${y}`} d={`M193,${y} q7,-7 14,0 q-7,7 -14,0`} />);
      if (level === 'hand_full' || level === 'hand_neck') {
        chest.push(<circle key={`l${y}`} cx="184" cy={y} r="1.6" />, <circle key={`r${y}`} cx="216" cy={y} r="1.6" />);
      }
    }
  }
  const border = [];
  if (level === 'hand_full' && hemY) {
    const zig = [];
    for (let x = 0; x <= 24; x += 1) zig.push(`${(x ? 'L' : 'M') + (120 + x * 6.6)},${hemY - 12 + (x % 2 ? -4 : 4)}`);
    border.push(<path key="hem" d={zig.join(' ')} fill="none" />);
  }
  if (level === 'hand_full' || level === 'beading') {
    sleeveEnds.forEach(([a, b], i) => border.push(<path key={`s${i}`} d={`M${a[0]},${a[1] - 8} L${b[0]},${b[1] - 8}`} strokeDasharray={level === 'beading' ? '1 4' : '4 3'} />));
  }
  const sparkle = level === 'stones' ? (
    <g fill="#fff" stroke="none">
      {[[184, 96], [216, 96], [200, 110], [176, 120], [224, 120], [192, 132], [208, 132]].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x},${y - 3} L${x + 1},${y} L${x},${y + 3} L${x - 1},${y} Z M${x - 3},${y} L${x},${y + 1} L${x + 3},${y} L${x},${y - 1} Z`} opacity="0.95" />
      ))}
    </g>
  ) : null;
  return (
    <g fill={thread} stroke={thread} strokeWidth="1.3" strokeLinecap="round" fillOpacity="0.95">
      {neck}
      <g fill="none">{chest}</g>
      {border}
      {sparkle}
    </g>
  );
}

function Cap({ kind, fill, thread, x = 318, y = 30, scale = 1 }) {
  if (!kind || kind === 'none') return null;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {kind === 'zanna' ? (
        <>
          <path d="M-30,34 C-30,4 -18,-8 0,-10 C18,-8 30,4 30,34 Z" fill={fill} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M-22,8 C-8,0 8,0 22,8" fill="none" stroke={INK} strokeWidth="1" opacity="0.6" />
          <path d="M-30,34 H30" stroke={INK} strokeWidth="1.5" />
        </>
      ) : (
        <>
          <path d="M-32,30 C-32,0 32,0 32,30 Z" fill={fill} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
          <g fill="none" stroke={thread} strokeWidth="1.2" opacity="0.9">
            <path d="M-24,22 C-14,8 14,8 24,22" />
            <path d="M-16,16 l4,-5 l4,5 l4,-5 l4,5 l4,-5 l4,5 l4,-5" />
          </g>
        </>
      )}
      <text x="0" y="52" textAnchor="middle" fontSize="10" fill={INK} opacity="0.6" fontFamily="var(--font-body)" letterSpacing="1.5">
        {kind === 'zanna' ? 'ZANNA' : 'HULA'}
      </text>
    </g>
  );
}

function build(family, sel, fill, thread, monogram) {
  const body = [];
  const under = [];
  let details = null;
  const monoText = (x, y, size = 11) =>
    monogram ? (
      <text x={x} y={y} fontSize={size} fill={thread} fontFamily="var(--font-display)" fontStyle="italic" fontWeight="700" letterSpacing="0.5" textAnchor="middle">
        {monogram}
      </text>
    ) : null;

  if (family === 'robe' || family === 'senator') {
    const short = family === 'senator';
    const hem = short ? 334 : 470;
    const fitIn = sel.fit === 'tailored' ? 8 : 0;
    const t = { long: 1, three_quarter: 0.66, short: 0.3 }[sel.sleeve] ?? 1;
    const L = sleeve([128, 88], [140, 150], [74, 300], [100, 306], t, 'l');
    const R = sleeve([128, 88], [140, 150], [74, 300], [100, 306], t, 'r');
    if (short || sel.trouser) {
      const tr = trousers(short ? 300 : hem - 30, 508, { style: sel.trouser || 'straight', width: short ? 44 : 38 });
      under.push(...tr.legs);
      details = tr.details;
    }
    body.push(L.path, R.path, `M128,88 L182,72 Q200,66 218,72 L272,88 L${260 - fitIn},150 L${264 - fitIn},${hem} Q200,${hem + 8} ${136 + fitIn},${hem} L${140 + fitIn},150 Z`);
    const n = necklineFor(sel.neckline || 'round', {});
    const pockets = new Set(sel.pockets || []);
    return {
      body,
      under,
      overlay: (
        <>
          {details}
          <path d={n.cut} fill="#000" fillOpacity="0.28" stroke={INK} strokeWidth="1.3" />
          {n.band && <path d={n.band} fill={fill} stroke={INK} strokeWidth="1.4" />}
          {n.line && <path d={n.line} stroke={INK} strokeWidth="1" />}
          {n.placket && (
            <g>
              <rect x={n.placket[0]} y={n.placket[1]} width={n.placket[2]} height={n.placket[3]} fill="none" stroke={INK} strokeWidth="1" />
              {[0, 1, 2, 3].map((k) => (
                <circle key={k} cx="200" cy={n.placket[1] + 10 + k * 18} r="2.4" fill={mix(fill, '#000', 0.5)} />
              ))}
            </g>
          )}
          {pockets.has('chest') && <path d="M222,140 h26 v22 h-26 z" fill="none" stroke={INK} strokeWidth="1" strokeDasharray="3 2" />}
          {pockets.has('side') && <path d={`M146,${short ? 250 : 300} l4,40 M254,${short ? 250 : 300} l-4,40`} stroke={INK} strokeWidth="1.2" />}
          <path d={`M140,150 L${144 + fitIn},${hem - 6} M260,150 L${256 - fitIn},${hem - 6}`} stroke={INK} strokeWidth="0.8" strokeDasharray="3 3" opacity="0.45" />
          <Embroidery level={sel.embroidery} thread={thread} hemY={hem} sleeveEnds={[L.end, R.end]} chestTo={short ? 170 : 190} />
          {monoText(160, 178)}
        </>
      ),
      sleeves: [L.end, R.end],
    };
  }

  if (family === 'riga') {
    const tr = trousers(468, 508, { style: sel.trouser || 'straight', width: 36 });
    under.push(...tr.legs, 'M140,420 L136,474 Q200,480 264,474 L260,420 Z');
    body.push('M182,70 Q200,64 218,70 L350,102 Q374,108 376,132 L382,300 Q384,330 366,342 L348,438 Q200,452 52,438 L34,342 Q16,330 18,300 L24,132 Q26,108 50,102 Z');
    const level = sel.embroidery || 'machine';
    return {
      body,
      under,
      overlay: (
        <>
          {tr.details}
          <path d="M182,70 L200,128 L218,70 Z" fill="#000" fillOpacity="0.28" stroke={INK} strokeWidth="1.3" />
          <path d="M360,136 Q368,220 362,300 M40,136 Q32,220 38,300 M92,330 C96,370 100,400 98,430 M308,330 C304,370 300,400 302,430" fill="none" stroke={INK} strokeWidth="0.9" opacity="0.4" strokeDasharray="4 4" />
          {/* the big embroidered pocket (aljihu) of a babban riga */}
          {level !== 'none' && (
            <g fill="none" stroke={thread} strokeWidth="1.3" opacity="0.95">
              <path d="M150,150 h56 v70 h-56 z" strokeDasharray={level === 'machine' ? '0' : '2 2'} />
              {[0, 1, 2].map((k) => (
                <circle key={k} cx="178" cy={168 + k * 18} r={level === 'hand_full' ? 7 : 5} />
              ))}
              {level === 'hand_full' && <path d="M150,236 q28,14 56,0 M150,250 q28,14 56,0" />}
            </g>
          )}
          <Embroidery level={level === 'machine' ? 'neck' : level} thread={thread} neckY={70} chestTo={150} hemY={438} dense />
          {monoText(250, 200, 12)}
        </>
      ),
      sleeves: [],
    };
  }

  if (family === 'gown') {
    const t = { long: 1, three_quarter: 0.66, bell: 1 }[sel.sleeve] ?? 1;
    const bell = sel.sleeve === 'bell';
    const L = sleeve([142, 86], [150, 140], [92, 296], [bell ? 136 : 114, bell ? 312 : 300], t, 'l');
    const R = sleeve([142, 86], [150, 140], [92, 296], [bell ? 136 : 114, bell ? 312 : 300], t, 'r');
    if (bell) {
      L.path = poly([[142, 86], [92, 296], [64, 318], [136, 312], [150, 140]]);
      R.path = poly(mirror([[142, 86], [92, 296], [64, 318], [136, 312], [150, 140]]));
    }
    if (sel.train === 'sweep') under.push('M240,420 C300,470 340,500 372,512 L200,512 Z');
    if (sel.train === 'cathedral') under.push('M230,380 C300,440 360,490 396,516 L180,516 Z');
    body.push(L.path, R.path, 'M142,86 L184,72 Q200,68 216,72 L258,86 L250,150 Q246,196 250,214 C278,300 300,420 312,500 Q200,512 88,500 C100,420 122,300 150,214 Q154,196 150,150 Z');
    const n = necklineFor(sel.neckline || 'round', {});
    const emb = sel.embellishment && sel.embellishment !== 'none' ? sel.embellishment : null;
    return {
      body,
      under,
      overlay: (
        <>
          <path d={n.cut} fill="#000" fillOpacity="0.28" stroke={INK} strokeWidth="1.3" />
          <path d="M150,214 Q200,224 250,214" fill="none" stroke={INK} strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
          <path d="M180,224 C176,320 170,420 160,500 M220,224 C224,320 230,420 240,500" fill="none" stroke={INK} strokeWidth="0.8" opacity="0.35" />
          {emb && <Embroidery level={emb} thread={emb === 'stones' ? '#fff' : thread} chestTo={150} sleeveEnds={[L.end, R.end]} />}
          {monoText(174, 190)}
        </>
      ),
    };
  }

  if (family === 'suit') {
    const tr = trousers(316, 508, { width: 42, front: sel.trouserFront });
    under.push(...tr.legs);
    const fitIn = sel.fit === 'tailored' ? 8 : 0;
    const L = sleeve([124, 92], [138, 156], [82, 314], [106, 318], 1, 'l');
    const R = sleeve([124, 92], [138, 156], [82, 314], [106, 318], 1, 'r');
    body.push(L.path, R.path, `M124,92 L180,74 Q200,70 220,74 L276,92 L${262 - fitIn},156 Q${256 - fitIn},230 ${266 - fitIn},334 Q200,350 ${134 + fitIn},334 Q${144 + fitIn},230 ${138 + fitIn},156 Z`);
    const db = sel.buttons === 'db6';
    const roll = db ? 196 : sel.buttons === 'sb1' ? 220 : 206;
    const lapel = {
      notch: 'M182,74 L162,100 L170,108 L158,116 L198,ROLL Z',
      peak: 'M182,74 L158,96 L150,90 L156,114 L198,ROLL Z',
      shawl: 'M182,74 Q146,124 198,ROLL Z',
    }[sel.lapel || 'notch'].replace('ROLL', roll);
    const btns = db
      ? [[186, 206], [214, 206], [186, 238], [214, 238], [186, 270], [214, 270]]
      : sel.buttons === 'sb1'
        ? [[200, 228]]
        : [[200, 216], [200, 252]];
    return {
      body,
      under,
      overlay: (
        <>
          {tr.details}
          <path d={`M182,74 L200,${roll} L218,74 Z`} fill="#f4f1ea" stroke={INK} strokeWidth="1.2" />
          <path d={`M194,78 L200,${roll - 30} L206,78 Z`} fill={mix(fill, '#000', 0.45)} opacity="0.9" />
          <path d={lapel} fill={fill} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
          <path d={lapel} fill="#fff" fillOpacity="0.08" transform="translate(400 0) scale(-1 1)" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
          <path d={`M200,${roll} L${db ? 214 : 200},334`} stroke={INK} strokeWidth="1.2" />
          {btns.map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="3.4" fill={mix(fill, '#000', 0.55)} stroke={INK} strokeWidth="0.6" />
          ))}
          <path d="M146,270 h34 M220,270 h34 M228,146 l24,-4" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
          {monoText(166, 314, 9)}
        </>
      ),
    };
  }

  if (family === 'shirt') {
    const fitIn = sel.fit === 'tailored' ? 8 : 0;
    const L = sleeve([126, 94], [140, 156], [84, 304], [108, 308], 1, 'l');
    const R = sleeve([126, 94], [140, 156], [84, 304], [108, 308], 1, 'r');
    body.push(L.path, R.path, `M126,94 L182,78 Q200,74 218,78 L274,94 L${260 - fitIn},156 L${262 - fitIn},330 Q232,322 200,344 Q168,322 ${138 + fitIn},330 L${140 + fitIn},156 Z`);
    const collar = sel.collar || 'classic';
    const leaf = { classic: 'M200,86 L178,74 L170,104 Z', cutaway: 'M200,86 L178,74 L158,96 Z', button_down: 'M200,86 L178,74 L172,106 Z' }[collar];
    const cuffDepth = sel.cuff === 'french' ? 22 : 16;
    return {
      body,
      under,
      overlay: (
        <>
          {collar === 'mandarin' ? (
            <path d="M180,80 Q200,88 220,80 L220,68 Q200,74 180,68 Z" fill={fill} stroke={INK} strokeWidth="1.4" />
          ) : (
            <>
              <path d={leaf} fill={fill} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
              <path d={leaf} fill={fill} transform="translate(400 0) scale(-1 1)" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
              {collar === 'button_down' && <circle cx="174" cy="100" r="1.8" fill={INK} />}
              {collar === 'button_down' && <circle cx="226" cy="100" r="1.8" fill={INK} />}
            </>
          )}
          <path d="M194,88 V338 M206,88 V336" stroke={INK} strokeWidth="1" opacity={sel.placket === 'hidden' ? 0.3 : 0.8} />
          {sel.placket !== 'hidden' && [0, 1, 2, 3, 4, 5].map((k) => <circle key={k} cx="200" cy={110 + k * 38} r="2.3" fill="#f4f1ea" stroke={INK} strokeWidth="0.7" />)}
          {[L.end, R.end].map(([a, b], i) => (
            <g key={i}>
              <path d={`M${a[0]},${a[1]} L${b[0]},${b[1]} L${b[0] + (i ? -2 : 2)},${b[1] - cuffDepth} L${a[0] + (i ? -3 : 3)},${a[1] - cuffDepth} Z`} fill={fill} stroke={INK} strokeWidth="1.2" />
              {sel.cuff === 'french' && <circle cx={(a[0] + b[0]) / 2} cy={(a[1] + b[1]) / 2 - cuffDepth / 2} r="2.6" fill={THREAD.gold} />}
            </g>
          ))}
          {monoText(162, 170, 10)}
        </>
      ),
    };
  }

  if (family === 'trouser') {
    const tr = trousers(104, 500, { width: 52, front: sel.front === 'pleat' ? 'pleat' : 'flat' });
    body.push(...tr.legs, 'M142,86 H258 V106 H142 Z');
    return {
      body,
      under,
      overlay: (
        <>
          {tr.details}
          {sel.waist === 'adjusters' ? (
            <path d="M142,92 h-10 v8 h10 M258,92 h10 v8 h-10" fill="none" stroke={INK} strokeWidth="1.2" />
          ) : (
            [156, 180, 220, 244].map((x) => <rect key={x} x={x} y="84" width="5" height="24" fill="none" stroke={INK} strokeWidth="1" />)
          )}
          {sel.hem === 'turnup' && <path d="M148,486 H198 M202,486 H252" stroke={INK} strokeWidth="1.4" />}
          <path d="M150,130 q14,10 30,4 M250,130 q-14,10 -30,4" fill="none" stroke={INK} strokeWidth="1" />
        </>
      ),
    };
  }

  // Caps on their own
  return { body: [], under: [], overlay: <Cap kind={sel.cap || 'hula'} fill={fill} thread={thread} x={200} y={200} scale={3} /> };
}

export const GarmentSketch = memo(function GarmentSketch({ category, fabric, selections = {}, monogram, className, title }) {
  const uid = useId().replace(/:/g, '');
  const family = familyOf(category);
  const hex = fabric?.hex || '#d9d0c0';
  const photo = swatchPhoto(fabric);
  const photoTile = usePhotoTile(photo);
  const threadKey = selections.thread;
  const thread =
    threadKey === 'gold' || threadKey === 'silver'
      ? THREAD[threadKey]
      : threadKey === 'contrast'
        ? lum(hex) > 0.5 ? '#2b2724' : '#f2ede2'
        : threadKey === 'tonal'
          ? mix(hex, lum(hex) > 0.5 ? '#000' : '#fff', 0.35)
          : lum(hex) > 0.62 ? '#a8843f' : THREAD.gold;
  const fill = `url(#fab-${uid})`;
  const { body, under, overlay } = build(family, selections, fill, thread, monogram);
  const shade = `url(#shade-${uid})`;

  return (
    <svg viewBox="0 0 400 520" className={className} role="img" aria-label={title || 'Sketch of your garment'}>
      <defs>
        <FabricPattern id={`fab-${uid}`} hex={hex} pattern={fabric?.pattern} photo={photo} photoTile={photoTile} />
        <linearGradient id={`shade-${uid}`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.16" />
        </linearGradient>
      </defs>
      <g strokeLinejoin="round" strokeLinecap="round">
        {under.map((d, i) => (
          <g key={`u${i}`}>
            <path d={d} fill={fill} />
            <path d={d} fill="#000" fillOpacity="0.1" stroke={INK} strokeWidth="1.5" />
          </g>
        ))}
        {body.map((d, i) => (
          <g key={`b${i}`}>
            <path d={d} fill={fill} />
            <path d={d} fill={shade} stroke={INK} strokeWidth="1.6" />
          </g>
        ))}
        {overlay}
        {family !== 'capOnly' && <Cap kind={selections.cap} fill={fill} thread={thread} />}
      </g>
    </svg>
  );
});
