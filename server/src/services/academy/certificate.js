/**
 * The certificate PDF: A4 landscape, ivory paper, a gold double rule and a
 * QR code that opens the public verification page. Drawn from the stored
 * certificate snapshot every time it is downloaded, so there is no file to
 * lose and a revoked certificate is marked as such everywhere at once.
 * PDFKit's built-in fonts have no ₦ glyph; none is needed here.
 */
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import env from '../../config/env.js';
import { getSetting } from '../settings.js';

const IVORY = '#FBF7EE';
const INK = '#1C1C1C';
const MUTED = '#6B6B6B';
const GOLD = '#B8955A';
const GOLD_SOFT = '#D9C39A';
const GREEN = '#1F4D3A';

const longDate = (d) => (d ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(d)) : '');

export const verifyUrl = (certNo) => `${env.CLIENT_URL}/verify/${encodeURIComponent(certNo)}`;

/** Draws the certificate into `out` (an HTTP response or any writable stream). */
export async function renderCertificate(cert, out) {
  const academy = await getSetting('academy', {});
  const snap = cert.snapshot || {};
  const qr = await QRCode.toBuffer(verifyUrl(cert.certNo), { margin: 0, width: 220, color: { dark: INK, light: IVORY } });

  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margin: 0,
    info: { Title: `${snap.programme} · ${snap.name}`, Author: 'North Wear Academy', Subject: `Certificate ${cert.certNo}` },
  });
  doc.pipe(out);
  const W = doc.page.width;
  const H = doc.page.height;
  const cx = W / 2;

  // Paper and frame
  doc.rect(0, 0, W, H).fill(IVORY);
  doc.lineWidth(2).strokeColor(GOLD).rect(24, 24, W - 48, H - 48).stroke();
  doc.lineWidth(0.6).strokeColor(GOLD_SOFT).rect(32, 32, W - 64, H - 64).stroke();
  for (const [x, y] of [[32, 32], [W - 32, 32], [32, H - 32], [W - 32, H - 32]]) {
    doc.save().translate(x, y).rotate(45).rect(-5, -5, 10, 10).fill(GOLD).restore();
  }

  const centred = (text, y, opts = {}) => doc.text(text, 60, y, { width: W - 120, align: 'center', ...opts });

  // Masthead
  doc.font('Times-Roman').fontSize(15).fillColor(INK);
  centred('N O R T H   W E A R   A C A D E M Y', 66, { characterSpacing: 1.5 });
  doc.font('Helvetica').fontSize(7.5).fillColor(GOLD);
  centred('TAILORING  ·  PATTERN  ·  DESIGN  ·  KANO', 88, { characterSpacing: 2.5 });

  doc.font('Times-Italic').fontSize(36).fillColor(INK);
  centred('Certificate of Completion', 124);

  doc.font('Helvetica').fontSize(10.5).fillColor(MUTED);
  centred('This is to certify that', 184);

  doc.font('Times-BoldItalic').fontSize(snap.name?.length > 28 ? 34 : 42).fillColor(INK);
  centred(snap.name || '', 206);
  doc.moveTo(cx - 170, 262).lineTo(cx + 170, 262).lineWidth(0.8).strokeColor(GOLD).stroke();

  doc.font('Helvetica').fontSize(10.5).fillColor(MUTED);
  centred('has successfully completed', 276);
  doc.font('Times-Roman').fontSize(24).fillColor(GREEN);
  centred(snap.programme || '', 296);
  doc.font('Helvetica').fontSize(10).fillColor(MUTED);
  centred([snap.cohort, snap.startDate && snap.endDate ? `${longDate(snap.startDate)} – ${longDate(snap.endDate)}` : null].filter(Boolean).join('   ·   '), 332);
  doc.font('Helvetica-Bold').fontSize(10).fillColor(INK);
  centred(`Awarded with ${cert.grade || 'Pass'}   ·   Issued ${longDate(cert.issuedAt)}`, 352, { characterSpacing: 0.4 });

  // Seal
  const sealY = 438;
  doc.circle(cx, sealY, 34).lineWidth(1.5).strokeColor(GOLD).stroke();
  doc.circle(cx, sealY, 28).lineWidth(0.5).strokeColor(GOLD_SOFT).stroke();
  doc.font('Times-Bold').fontSize(20).fillColor(GOLD).text('NW', cx - 30, sealY - 11, { width: 60, align: 'center' });

  // Signatures
  const sig = (x, name, role) => {
    doc.font('Times-Italic').fontSize(20).fillColor(INK).text(name || ' ', x, 420, { width: 200, align: 'center' });
    doc.moveTo(x + 10, 448).lineTo(x + 190, 448).lineWidth(0.6).strokeColor(INK).stroke();
    doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(role, x, 455, { width: 200, align: 'center', characterSpacing: 1 });
  };
  sig(84, snap.tutor, 'LEAD TUTOR');
  sig(cx + 74, academy.directorName, academy.directorTitle?.toUpperCase() || 'DIRECTOR, NORTH WEAR ACADEMY');

  // Verification block
  doc.image(qr, W - 128, H - 132, { width: 62 });
  doc.font('Helvetica').fontSize(7).fillColor(MUTED).text('SCAN TO VERIFY', W - 140, H - 64, { width: 86, align: 'center', characterSpacing: 0.8 });
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(INK).text(cert.certNo, 56, H - 82, { characterSpacing: 0.8 });
  doc.font('Helvetica').fontSize(7.5).fillColor(MUTED).text(verifyUrl(cert.certNo), 56, H - 68);

  if (cert.status === 'revoked') {
    doc.save().rotate(-24, { origin: [cx, H / 2] }).font('Helvetica-Bold').fontSize(96).fillColor('#9B2C2C').opacity(0.16);
    doc.text('REVOKED', 0, H / 2 - 50, { width: W, align: 'center', characterSpacing: 8 });
    doc.restore();
  }

  doc.end();
  return new Promise((resolve, reject) => {
    out.on('finish', resolve);
    out.on('error', reject);
  });
}
