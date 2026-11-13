// Generates the PDF fixtures used by extractPdf tests. Run: npm run fixtures:pdf
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../src/test/fixtures/pdf');
mkdirSync(outDir, { recursive: true });

const W = 612;
const H = 792;
const SENTENCES = [
  'Reading scientific papers aloud helps researchers keep up with the literature while commuting.',
  'We describe a pipeline that extracts structured text from published articles and reads it back.',
  'Prior systems struggled with multi-column layouts, running headers and embedded figures.',
  'Our approach groups text by baseline and column before assembling paragraphs and sections.',
  'Participants listened to twenty articles and rated the clarity of the resulting audio.',
  'Results indicate that structured extraction substantially improves perceived listening quality.',
];

function paragraph(n) {
  return Array.from({ length: n }, (_, i) => SENTENCES[i % SENTENCES.length]).join(' ');
}

async function twoColumn() {
  const pdf = await PDFDocument.create();
  const body = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages = [pdf.addPage([W, H]), pdf.addPage([W, H])];

  const wrap = (text, width, font, size) => {
    const lines = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) > width && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };

  // A cursor writes lines top-down within a column.
  const cursor = (page, x, width, top) => ({
    page,
    x,
    width,
    y: top,
    heading(text) {
      this.y -= 8;
      page.drawText(text, { x, y: this.y, size: 11, font: bold });
      this.y -= 16;
    },
    text(t) {
      for (const l of wrap(t, width, body, 10)) {
        page.drawText(l, { x, y: this.y, size: 10, font: body });
        this.y -= 12;
      }
      this.y -= 10;
    },
  });

  const LEFT = { x: 54, w: 244 };
  const RIGHT = { x: 314, w: 244 };

  // Page 1: title, abstract (full width), then two columns.
  const p1 = pages[0];
  p1.drawText('Structured Extraction for Listening to Scientific Papers', {
    x: 54,
    y: 740,
    size: 14,
    font: bold,
  });
  p1.drawText('A. Researcher and B. Scientist', { x: 54, y: 722, size: 10, font: body });
  const abs = cursor(p1, 54, 504, 700);
  abs.heading('Abstract');
  abs.text(paragraph(4));

  const l1 = cursor(p1, LEFT.x, LEFT.w, 600);
  l1.heading('1 Introduction');
  l1.text(paragraph(6));
  l1.text(paragraph(6));
  const r1 = cursor(p1, RIGHT.x, RIGHT.w, 600);
  r1.heading('2 Methods');
  r1.text(paragraph(6));
  r1.text(paragraph(6));

  // Page 2: results with a figure in the left column.
  const p2 = pages[1];
  const l2 = cursor(p2, LEFT.x, LEFT.w, 730);
  l2.heading('3 Results');
  l2.text(paragraph(5));
  const rectTop = l2.y;
  p2.drawRectangle({
    x: LEFT.x,
    y: rectTop - 150,
    width: LEFT.w,
    height: 150,
    borderColor: rgb(0.2, 0.2, 0.2),
    borderWidth: 1,
    color: rgb(0.85, 0.92, 0.88),
  });
  l2.y = rectTop - 150 - 14;
  l2.text('Figure 1. Mean clarity ratings for structured and unstructured extraction.');
  l2.text(paragraph(4));
  const r2 = cursor(p2, RIGHT.x, RIGHT.w, 730);
  r2.text(paragraph(6));
  r2.text(paragraph(6));
  r2.text(paragraph(4));

  pages.forEach((p, i) => p.drawText(`Page ${i + 1}`, { x: W / 2 - 15, y: 30, size: 9, font: body }));
  pdf.setTitle('Structured Extraction for Listening to Scientific Papers');
  writeFileSync(resolve(outDir, 'two-column.pdf'), await pdf.save());
}

async function scanned() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([W, H]);
  // Image-only page: drawn shapes, no text operators.
  page.drawRectangle({ x: 60, y: 100, width: 490, height: 600, color: rgb(0.9, 0.9, 0.9) });
  for (let i = 0; i < 20; i++)
    page.drawRectangle({ x: 80, y: 120 + i * 28, width: 440 - (i % 3) * 40, height: 8, color: rgb(0.2, 0.2, 0.2) });
  writeFileSync(resolve(outDir, 'scanned.pdf'), await pdf.save());
}

await twoColumn();
await scanned();
console.log('PDF fixtures written to', outDir);
