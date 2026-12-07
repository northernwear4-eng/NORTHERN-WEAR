import { useEffect, useRef, useState } from 'react';
import { CameraOff, Check, X } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import s from './academyAdmin.module.scss';

/**
 * Continuous QR scanning for the register. Uses the browser's own
 * BarcodeDetector where it exists (Chrome on Android), and falls back to
 * jsQR (loaded only when needed) everywhere else, including iPhones.
 *
 * onCode(code) → Promise<{ ok, message }>. The same code is ignored for a few
 * seconds so a student holding their phone up isn't marked twenty times.
 */
export function QrScanner({ onCode }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const recent = useRef(new Map());
  const busy = useRef(false);
  const [state, setState] = useState('starting'); // starting · live · denied · unsupported · error
  const [flash, setFlash] = useState(null); // { tone: 'ok'|'bad', message }
  const [log, setLog] = useState([]);
  const [manual, setManual] = useState('');

  const handle = async (code) => {
    const now = Date.now();
    if (busy.current || now - (recent.current.get(code) || 0) < 4000) return;
    busy.current = true;
    recent.current.set(code, now);
    try {
      const res = await onCode(code);
      setFlash({ tone: res.ok ? 'ok' : 'bad', message: res.message });
      setLog((l) => [{ id: now, ok: res.ok, message: res.message }, ...l].slice(0, 30));
      if (res.ok) navigator.vibrate?.(60);
    } finally {
      busy.current = false;
      setTimeout(() => setFlash(null), 1600);
    }
  };
  const handleRef = useRef(handle);
  handleRef.current = handle;

  useEffect(() => {
    let stream;
    let raf;
    let stopped = false;
    let last = 0;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) return setState('unsupported');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch (err) {
        return setState(err.name === 'NotAllowedError' ? 'denied' : 'error');
      }
      if (stopped) return stream.getTracks().forEach((t) => t.stop());
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play().catch(() => {});
      setState('live');

      let detect;
      if ('BarcodeDetector' in window) {
        try {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          detect = async () => (await detector.detect(video))[0]?.rawValue;
        } catch {
          detect = null;
        }
      }
      if (!detect) {
        const { default: jsQR } = await import('jsqr');
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        detect = async () => {
          const w = video.videoWidth;
          const h = video.videoHeight;
          if (!w || !h) return null;
          // Scan the middle of the frame at a modest size: fast on old phones.
          const size = Math.min(w, h);
          const scale = Math.min(1, 480 / size);
          canvas.width = canvas.height = Math.round(size * scale);
          ctx.drawImage(video, (w - size) / 2, (h - size) / 2, size, size, 0, 0, canvas.width, canvas.height);
          return jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data;
        };
      }

      const tick = async (t) => {
        if (stopped) return;
        if (t - last > 180 && video.readyState >= 2) {
          last = t;
          const code = await detect().catch(() => null);
          if (code) handleRef.current(code);
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }

    start();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const problem = {
    denied: 'The camera is blocked. Allow it in your browser’s site settings, or tick students off the list instead.',
    unsupported: 'This browser can’t use the camera here. Tick students off the list instead.',
    error: 'We couldn’t start the camera. Close other apps using it and try again.',
  }[state];

  return (
    <div className={s.scanner}>
      <div className={s.viewfinder}>
        {problem ? (
          <div className={s.scanError}>
            <div>
              <CameraOff size={32} aria-hidden="true" />
              <p>{problem}</p>
            </div>
          </div>
        ) : (
          <>
            <video ref={videoRef} playsInline muted aria-label="Camera view" />
            <span className={s.frame} data-flash={flash?.tone} aria-hidden="true" />
            <p className={s.scanStatus} role="status" aria-live="polite">
              {flash?.message || (state === 'starting' ? 'Starting the camera…' : 'Hold the student’s pass inside the square')}
            </p>
          </>
        )}
        <canvas ref={canvasRef} hidden />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (manual.trim()) handle(manual.trim()).then(() => setManual(''));
        }}
        style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}
      >
        <div style={{ flex: 1 }}>
          <Input label="Or paste a pass code" placeholder="NWA1.…" value={manual} onChange={(e) => setManual(e.target.value)} autoComplete="off" />
        </div>
        <Button type="submit" variant="secondary" disabled={!manual.trim()}>
          Mark
        </Button>
      </form>

      {log.length > 0 && (
        <ul className={s.scanLog} aria-label="Scanned so far">
          {log.map((l) => (
            <li key={l.id} data-ok={l.ok || undefined}>
              {l.ok ? <Check size={16} aria-hidden="true" /> : <X size={16} aria-hidden="true" />}
              {l.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
