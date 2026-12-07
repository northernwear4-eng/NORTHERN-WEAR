import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { Award, Check, Circle, Download, ExternalLink, Linkedin, Share2, X } from 'lucide-react';
import { learnApi } from '@/lib/endpoints';
import { formatNaira } from '@/lib/format';
import { cohortDates, linkedInCertUrl, longDate } from '@/lib/academy';
import { usePrefersReducedMotion } from '@/hooks/useMediaQuery';
import { Button, IconButton } from '@/components/ui';
import s from './workspace.module.scss';

const KEY = (certNo) => `nw-cert-celebrated:${certNo}`;
export const celebrated = (certNo) => {
  try {
    return localStorage.getItem(KEY(certNo)) === '1';
  } catch {
    return true;
  }
};

function useCertActions(cert) {
  const [downloading, setDownloading] = useState(false);
  const verifyUrl = `${window.location.origin}/verify/${cert.certNo}`;
  const download = async () => {
    setDownloading(true);
    try {
      await learnApi.certificatePdf(cert.certNo);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDownloading(false);
    }
  };
  const share = async () => {
    const text = `I've completed ${cert.programme} at the North Wear Academy.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'My North Wear Academy certificate', text, url: verifyUrl });
      } catch {
        /* they closed the share sheet */
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${verifyUrl}`);
      toast.success('Link copied', { description: 'Paste it anywhere: it opens your verification page.' });
    } catch {
      toast(verifyUrl);
    }
  };
  return { download, downloading, share, verifyUrl, linkedIn: linkedInCertUrl(cert) };
}

export function CertificateTab({ course, onCelebrate, onPay }) {
  const { certificate, programme, billing } = course;
  const cert = certificate.issued;

  if (cert) return <Issued cert={cert} onCelebrate={onCelebrate} />;

  const passed = certificate.checks.filter((c) => c.passed).length;
  return (
    <div className={s.certWrap}>
      <section className={s.card} aria-labelledby="cert-progress">
        <h2 id="cert-progress" className={s.cardTitle}>
          Your path to the certificate
        </h2>
        <p className={s.muted}>
          {passed} of {certificate.checks.length} done. It’s issued automatically the moment the last one is ticked; you don’t need to ask.
        </p>
        <ol className={s.checks}>
          {certificate.checks.map((k) => (
            <li key={k.key} data-ok={k.passed || undefined}>
              <span className={s.checkIcon}>{k.passed ? <Check size={16} aria-hidden="true" /> : <Circle size={16} aria-hidden="true" />}</span>
              <span>
                <strong>{k.label}</strong>
                <span className={s.checkDetail}>{k.detail}</span>
                <span className={s.checkBar} aria-hidden="true">
                  <span style={{ width: `${Math.round((k.progress || 0) * 100)}%` }} />
                </span>
              </span>
              {k.key === 'fees' && !k.passed && (
                <Button size="sm" onClick={onPay}>
                  Pay {formatNaira(billing.balanceDue)}
                </Button>
              )}
              <span className="visually-hidden">{k.passed ? 'Done' : 'Not yet'}</span>
            </li>
          ))}
        </ol>
      </section>
      <aside className={s.certPreview} aria-hidden="true">
        <Award size={28} />
        <p className={s.certPreviewTitle}>Certificate of Completion</p>
        <p className={s.certPreviewName}>{programme.title}</p>
        <p className={s.muted}>Numbered, signed by your tutor, with a QR code employers can scan to check it.</p>
      </aside>
    </div>
  );
}

function Issued({ cert, onCelebrate }) {
  const { download, downloading, share, verifyUrl, linkedIn } = useCertActions(cert);
  return (
    <div className={s.issued}>
      <div className={s.certCard} data-revoked={cert.status === 'revoked' || undefined}>
        <p className={s.certEyebrow}>North Wear Academy</p>
        <p className={s.certHeading}>Certificate of Completion</p>
        <p className={s.certName}>{cert.name}</p>
        <p className={s.certProgramme}>{cert.programme}</p>
        <p className={s.certMeta}>
          {cert.cohort} · {cohortDates(cert)} · {cert.grade}
        </p>
        <p className={s.certNo}>{cert.certNo}</p>
        {cert.status === 'revoked' && <p className={s.revoked}>Revoked{cert.revokedReason ? `: ${cert.revokedReason}` : ''}</p>}
      </div>
      {cert.status === 'valid' && (
        <div className={s.certActions}>
          <Button iconLeft={<Download size={16} />} loading={downloading} onClick={download}>
            Download PDF
          </Button>
          <Button variant="secondary" iconLeft={<Share2 size={16} />} onClick={share}>
            Share
          </Button>
          <Button variant="secondary" href={linkedIn} target="_blank" rel="noreferrer" iconLeft={<Linkedin size={16} />}>
            Add to LinkedIn
          </Button>
          <Button variant="ghost" href={verifyUrl} target="_blank" rel="noreferrer" iconLeft={<ExternalLink size={16} />}>
            Verification page
          </Button>
          <button type="button" className={s.textLink} onClick={onCelebrate}>
            Celebrate again
          </button>
        </div>
      )}
      <p className={s.muted}>Issued {longDate(cert.issuedAt)}. Anyone can confirm it at {verifyUrl.replace(/^https?:\/\//, '')}.</p>
    </div>
  );
}

/** Full-screen moment when the certificate arrives. Shown once per certificate. */
export function Celebration({ cert, course, onClose }) {
  const { download, downloading, share, linkedIn } = useCertActions(cert);
  const reduced = usePrefersReducedMotion();
  const dialogRef = useRef(null);
  const close = () => {
    try {
      localStorage.setItem(KEY(cert.certNo), '1');
    } catch {
      /* private mode */
    }
    onClose();
  };
  useEffect(() => {
    const prev = document.activeElement;
    dialogRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div className={s.celebrate} role="dialog" aria-modal="true" aria-labelledby="celebrate-title" ref={dialogRef} tabIndex={-1}>
      {!reduced && <Confetti />}
      <div className={s.celebrateCard}>
        <IconButton label="Close" className={s.celebrateClose} onClick={close}>
          <X size={20} />
        </IconButton>
        <span className={s.celebrateSeal} aria-hidden="true">
          <Award size={34} />
        </span>
        <p className={s.certEyebrow}>Mun taya ka murna</p>
        <h2 id="celebrate-title" className={s.celebrateTitle}>
          You did it, {cert.name?.split(' ')[0]}.
        </h2>
        <p className={s.celebrateText}>
          You’ve completed <strong>{course.programme.title}</strong> with a <strong>{cert.grade}</strong>. Your certificate number is {cert.certNo}.
        </p>
        <div className={s.certActions} style={{ justifyContent: 'center' }}>
          <Button iconLeft={<Download size={16} />} loading={downloading} onClick={download}>
            Download certificate
          </Button>
          <Button variant="secondary" iconLeft={<Share2 size={16} />} onClick={share}>
            Share
          </Button>
          <Button variant="secondary" href={linkedIn} target="_blank" rel="noreferrer" iconLeft={<Linkedin size={16} />}>
            Add to LinkedIn
          </Button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/** A few seconds of paper confetti in the brand colours. No library needed. */
function Confetti() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);
    const colours = ['#B8955A', '#1F4D3A', '#F3EAD9', '#D9C39A', '#2E7D4F'];
    const pieces = Array.from({ length: 140 }, () => ({
      x: Math.random() * canvas.width,
      y: -Math.random() * canvas.height * 0.6,
      w: (6 + Math.random() * 6) * dpr,
      h: (8 + Math.random() * 10) * dpr,
      vy: (2 + Math.random() * 3) * dpr,
      vx: (Math.random() - 0.5) * 1.5 * dpr,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.2,
      c: colours[Math.floor(Math.random() * colours.length)],
    }));
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const t = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.globalAlpha = t > 4000 ? Math.max(0, 1 - (t - 4000) / 1200) : 1;
      for (const p of pieces) {
        p.x += p.vx + Math.sin((t / 600) + p.rot) * 0.6 * dpr;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot)));
        ctx.restore();
      }
      if (t < 5200) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return <canvas ref={ref} className={s.confetti} aria-hidden="true" />;
}
