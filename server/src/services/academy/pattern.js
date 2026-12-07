/**
 * Printable pattern sheet for "pattern" lessons: a 1 cm cutting grid with the
 * lesson's notes and a measurement table to fill in by hand. Generated on
 * request so tutors only have to write the lesson text.
 */
import PDFDocument from 'pdfkit';

const INK = '#1C1C1C';
const MUTED = '#6B6B6B';
const GRID = '#E7E2D9';
const GRID_STRONG = '#CFC6B6';
const GOLD = '#B8955A';
const CM = 28.3465; // points per centimetre

export function renderPatternSheet({ lesson, programme, student }, out) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `${lesson.title} · pattern sheet`, Author: 'North Wear Academy' } });
  doc.pipe(out);
  const W = doc.page.width;
  const left = 40;
  const right = W - 40;

  doc.font('Times-Roman').fontSize(11).fillColor(INK).text('N O R T H   W E A R   A C A D E M Y', left, 40, { characterSpacing: 1 });
  doc.font('Helvetica').fontSize(7.5).fillColor(GOLD).text(`${programme.title.toUpperCase()}  ·  WEEK ${lesson.week}`, left, 56, { characterSpacing: 1.5 });
  doc.font('Times-Roman').fontSize(22).fillColor(INK).text(lesson.title, left, 76, { width: right - left });
  if (student) doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(`Prepared for ${student}`, left, 76, { width: right - left, align: 'right' });

  const notes = (lesson.content || '').trim();
  doc.font('Helvetica').fontSize(9.5).fillColor(INK).text(notes || 'Follow your tutor’s demonstration. Mark grainlines before cutting.', left, 110, { width: right - left, lineGap: 2 });

  // Measurement table to fill in by hand
  const rows = ['Chest', 'Waist', 'Hips', 'Shoulder', 'Sleeve', 'Length'];
  let y = doc.y + 14;
  doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text('MEASUREMENTS (cm)', left, y, { characterSpacing: 1 });
  y += 14;
  const colW = (right - left) / rows.length;
  rows.forEach((r, i) => {
    const x = left + i * colW;
    doc.rect(x, y, colW - 6, 34).lineWidth(0.6).strokeColor(GRID_STRONG).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(MUTED).text(r, x + 6, y + 5);
  });
  y += 48;

  // 1 cm grid, heavier every 5 cm
  const bottom = doc.page.height - 60;
  const gridTop = y;
  for (let gx = left, i = 0; gx <= right + 0.1; gx += CM, i += 1) {
    doc.moveTo(gx, gridTop).lineTo(gx, bottom).lineWidth(i % 5 ? 0.25 : 0.6).strokeColor(i % 5 ? GRID : GRID_STRONG).stroke();
  }
  for (let gy = gridTop, i = 0; gy <= bottom + 0.1; gy += CM, i += 1) {
    doc.moveTo(left, gy).lineTo(right, gy).lineWidth(i % 5 ? 0.25 : 0.6).strokeColor(i % 5 ? GRID : GRID_STRONG).stroke();
  }
  // A test square to check the printer kept the scale
  doc.rect(left, gridTop, CM * 5, CM * 5).lineWidth(1.2).strokeColor(GOLD).stroke();
  doc.font('Helvetica').fontSize(7).fillColor(GOLD).text('5 cm test square: measure after printing (print at 100%, not “fit to page”)', left + CM * 5 + 8, gridTop + 4);

  doc.font('Helvetica').fontSize(7).fillColor(MUTED).text('North Wear Academy · for students’ own use', left, doc.page.height - 44, { width: right - left, align: 'center' });
  doc.end();
}
