import type { PDFPageProxy } from 'pdfjs-dist';
import type { CaptionHit, PdfPageText, PdfTextItem } from './types';

type Box = { x: number; y: number; w: number; h: number };

const MIN_REGION = 0.15;
const COLUMN_SPLIT = 0.45;

/** Renders a region (PDF user space, y-up, `y` = bottom edge) of the page to a JPEG blob. */
export async function snapshotRegion(page: PDFPageProxy, bbox: Box, scale = 2): Promise<Blob> {
  const viewport = page.getViewport({ scale });
  const [x1, y1] = viewport.convertToViewportPoint(bbox.x, bbox.y);
  const [x2, y2] = viewport.convertToViewportPoint(bbox.x + bbox.w, bbox.y + bbox.h);
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const width = Math.max(1, Math.ceil(Math.abs(x2 - x1)));
  const height = Math.max(1, Math.ceil(Math.abs(y2 - y1)));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  await page.render({ canvas, canvasContext: ctx, viewport, transform: [1, 0, 0, 1, -left, -top] }).promise;
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode snapshot'))), 'image/jpeg', 0.85),
  );
}

const textItems = (page: PdfPageText) => page.items.filter((i) => i.str.trim());

/** The x-range of the column a caption sits in, or null if the page is not two-column. */
function columnRange(page: PdfPageText, bbox: Box): { x0: number; x1: number } | null {
  const mid = page.width / 2;
  const items = textItems(page);
  const left = items.filter((i) => i.x + i.w <= mid + page.width * 0.02);
  const right = items.filter((i) => i.x >= mid - page.width * 0.02);
  if (left.length < 5 || right.length < 5) return null;
  const range = (xs: PdfTextItem[]) => ({
    x0: Math.min(...xs.map((i) => i.x)),
    x1: Math.max(...xs.map((i) => i.x + i.w)),
  });
  return bbox.x < page.width * COLUMN_SPLIT ? range(left) : range(right);
}

/**
 * Where to crop for a caption, in PDF units (y-up). Figures: from just above the caption up to the
 * previous text above it in the same column (or the page top). Tables: the caption plus the lines
 * below it until a paragraph gap of more than three line heights. Falls back to the whole page when
 * the region is under 15% of the page height.
 */
export function captionCropRegion(hit: CaptionHit, page: PdfPageText): Box {
  const whole: Box = { x: 0, y: 0, w: page.width, h: page.height };
  const col = columnRange(page, hit.bbox);
  const pad = 4;
  const x = col ? Math.max(0, col.x0 - pad) : 0;
  const w = col ? Math.min(page.width, col.x1 + pad) - x : page.width;
  const inColumn = (i: PdfTextItem) => !col || (i.x < col.x1 && i.x + i.w > col.x0);
  const items = textItems(page).filter(inColumn);
  const captionTop = hit.bbox.y + hit.bbox.h;
  const lineHeight = Math.max(hit.bbox.h > 0 ? Math.min(hit.bbox.h, 14) : 0, 10) * 1.2;

  let y: number;
  let top: number;
  if (hit.kind === 'figure') {
    const above = items.filter((i) => i.y > captionTop + 1);
    const prevBaseline = above.length ? Math.min(...above.map((i) => i.y)) : null;
    y = captionTop + 2;
    top = prevBaseline === null ? page.height : prevBaseline - lineHeight * 0.25;
  } else {
    const below = items
      .filter((i) => i.y < hit.bbox.y - 1)
      .sort((a, b) => b.y - a.y);
    let last = hit.bbox.y;
    for (const it of below) {
      if (last - it.y > 3 * lineHeight) break;
      last = it.y;
    }
    y = Math.max(0, last - lineHeight * 0.4);
    top = captionTop + pad;
  }
  top = Math.min(top, page.height);
  const h = top - y;
  if (h < page.height * MIN_REGION || w <= 0) return whole;
  return { x, y, w, h };
}
