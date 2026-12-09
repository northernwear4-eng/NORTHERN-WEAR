/**
 * Invoice / receipt PDF. Uses PDFKit's built-in fonts (no font files to ship);
 * they have no ₦ glyph, so amounts print as "NGN 85,000".
 */
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { ORDER_STATUS_LABELS, MANUAL_PAYMENT_METHODS } from '@northwear/shared/constants';
import env from '../../config/env.js';
import { Payment } from '../../models/index.js';
import { getSetting } from '../settings.js';

const INK = '#1C1C1C';
const MUTED = '#6B6B6B';
const LINE = '#E7E2D9';
const GOLD = '#B8955A';
const GREEN = '#1F4D3A';

const money = (n) => `NGN ${Math.round(n || 0).toLocaleString('en-NG')}`;
const date = (d) => (d ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(d)) : '—');

export async function renderInvoice(order, res) {
  const [biz, payments] = await Promise.all([
    getSetting('business', {}),
    Payment.find({ ref: { $in: order.paymentRefs || [] }, status: 'success' }).sort({ paidAt: 1 }).lean(),
  ]);
  const trackUrl = `${env.CLIENT_URL}/account/orders/${order._id}`;
  const qr = await QRCode.toBuffer(trackUrl, { margin: 0, width: 160, color: { dark: INK, light: '#FFFFFF' } });

  const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: `North Wear ${order.orderNo}`, Author: 'North Wear' } });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="north-wear-${order.orderNo}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  doc.pipe(res);

  const left = 56;
  const right = doc.page.width - 56;
  const width = right - left;

  // Masthead
  doc.font('Times-Roman').fontSize(24).fillColor(INK).text('N O R T H   W E A R', left, 56, { characterSpacing: 1 });
  doc.font('Helvetica').fontSize(7.5).fillColor(GOLD).text('BESPOKE  ·  AREWA', left, 86, { characterSpacing: 2 });
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED)
    .text([biz.address || `${biz.city || 'Kano'}, Nigeria`, biz.phone, biz.email].filter(Boolean).join('\n'), left, 56, { width, align: 'right', lineGap: 2 });
  doc.moveTo(left, 110).lineTo(right, 110).lineWidth(0.6).strokeColor(LINE).stroke();

  // Title + meta
  const paidInFull = order.balanceDue <= 0;
  doc.font('Times-Roman').fontSize(20).fillColor(INK).text(paidInFull ? 'Receipt' : 'Invoice', left, 130);
  const meta = [
    ['Order', order.orderNo],
    ['Date', date(order.createdAt)],
    ['Status', ORDER_STATUS_LABELS[order.status]],
    ['Ready by', date(order.dueDate)],
  ];
  let y = 162;
  for (const [k, v] of meta) {
    doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(k.toUpperCase(), left, y, { characterSpacing: 1 });
    doc.font('Helvetica').fontSize(10).fillColor(INK).text(v, left + 70, y - 1);
    y += 16;
  }
  // Billed to
  const c = order.contact || {};
  doc.font('Helvetica').fontSize(8).fillColor(MUTED).text('BILLED TO', left + width / 2, 162, { characterSpacing: 1 });
  doc.font('Helvetica').fontSize(10).fillColor(INK).text([c.name, c.email, c.phone].filter(Boolean).join('\n'), left + width / 2, 176, { lineGap: 2 });
  if (order.delivery?.method === 'delivery' && order.delivery.address) {
    const a = order.delivery.address;
    doc.fillColor(MUTED).fontSize(9).text([a.line1, `${a.city}, ${a.state}`].join('\n'), { lineGap: 2 });
  } else {
    doc.fillColor(MUTED).fontSize(9).text('Pickup at the workshop');
  }

  // Items table
  y = Math.max(doc.y, y) + 28;
  const cols = { item: left, qty: right - 190, unit: right - 140, total: right - 70 };
  doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED);
  doc.text('ITEM', cols.item, y, { characterSpacing: 1 });
  doc.text('QTY', cols.qty, y, { width: 30, align: 'right' });
  doc.text('PRICE', cols.unit, y, { width: 64, align: 'right' });
  doc.text('TOTAL', cols.total, y, { width: 70, align: 'right' });
  y += 14;
  doc.moveTo(left, y).lineTo(right, y).strokeColor(LINE).stroke();
  y += 10;

  for (const i of order.items) {
    const market = i.kind === 'product';
    const detail = market
      ? i.sewing
        ? [`${i.qty} ${i.unit || 'yard'}s of ${i.productName}`, i.variantLabel, `sewn into ${i.sewing.styleName} (sewing ${money(i.sewing.price)})`].filter(Boolean).join(' · ')
        : [i.variantLabel, `Ready-made, sold by the ${i.unit || 'piece'}`].filter(Boolean).join(' · ')
      : [i.ownFabric ? 'In the customer’s own fabric' : i.fabricName, ...(i.selectionLabels || []), i.monogram ? `Monogram: ${i.monogram}` : null].filter(Boolean).join(' · ');
    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(market ? (i.sewing ? `${i.sewing.styleName}, sewn to measure` : i.productName) : i.styleName, cols.item, y, { width: cols.qty - cols.item - 16 });
    const nameBottom = doc.y;
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(detail, cols.item, nameBottom + 2, { width: cols.qty - cols.item - 16, lineGap: 1 });
    const rowBottom = doc.y;
    doc.font('Helvetica').fontSize(10).fillColor(INK);
    doc.text(String(i.qty), cols.qty, y, { width: 30, align: 'right' });
    doc.text(money(i.unitPrice), cols.unit - 10, y, { width: 74, align: 'right' });
    doc.text(money(i.lineTotal), cols.total - 10, y, { width: 80, align: 'right' });
    y = rowBottom + 12;
    doc.moveTo(left, y - 6).lineTo(right, y - 6).strokeColor(LINE).stroke();
    if (y > doc.page.height - 220) {
      doc.addPage();
      y = 56;
    }
  }

  // Totals
  y += 6;
  const totals = [
    ['Subtotal', money(order.subtotal)],
    ...(order.deliveryFee ? [['Delivery', money(order.deliveryFee)]] : []),
    ...(order.discount ? [['Discount', `- ${money(order.discount)}`]] : []),
    ['Total', money(order.total), true],
    ['Paid', money(order.amountPaid)],
    ['Balance due', money(order.balanceDue), true],
  ];
  for (const [k, v, strong] of totals) {
    doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(strong ? 11 : 10).fillColor(k === 'Balance due' && order.balanceDue > 0 ? GREEN : INK);
    doc.text(k, right - 220, y, { width: 120 });
    doc.text(v, right - 110, y, { width: 110, align: 'right' });
    y += strong ? 20 : 16;
  }

  // Payments
  if (payments.length) {
    y += 14;
    doc.font('Helvetica').fontSize(8).fillColor(MUTED).text('PAYMENTS', left, y, { characterSpacing: 1 });
    y += 14;
    for (const p of payments) {
      const via = p.provider === 'manual' ? MANUAL_PAYMENT_METHODS[p.metadata?.method] || 'In person' : p.provider === 'mock' ? 'Test payment' : 'Paystack';
      doc.font('Helvetica').fontSize(9).fillColor(INK).text(`${date(p.paidAt)}   ${money(p.amount)}   ${via}   Ref ${p.ref}`, left, y);
      y += 14;
    }
  }

  // Footer with QR to live tracking
  const fy = doc.page.height - 140;
  doc.moveTo(left, fy).lineTo(right, fy).strokeColor(LINE).stroke();
  doc.image(qr, left, fy + 16, { width: 64 });
  doc.font('Helvetica').fontSize(8.5).fillColor(MUTED)
    .text('Scan to track this order live.', left + 80, fy + 20)
    .text('Alterations within 30 days of collection are free. Thank you for choosing North Wear.', left + 80, fy + 36, { width: width - 80 });
  doc.end();
}
