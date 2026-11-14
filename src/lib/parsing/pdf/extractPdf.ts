import type { PDFPageProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { assessCompleteness } from '../completeness';
import type { Block, ParsedDoc, Section } from '../model';
import { layoutToDocument } from './layout';
import { loadPdfjs, standardFontDataUrl } from './pdfjsLoader';
import { captionCropRegion, snapshotRegion } from './snapshot';
import type { PdfPageText, PdfTextItem } from './types';

export class PdfNoTextError extends Error {
  constructor() {
    super('This PDF has no selectable text, so it cannot be read aloud.');
    this.name = 'PdfNoTextError';
  }
}

/** pdf.js could not open the file: it isn't a (readable) PDF, or it needs a password. */
export class PdfOpenError extends Error {
  readonly reason: 'invalid' | 'password';
  readonly cause?: unknown;
  constructor(reason: 'invalid' | 'password', cause?: unknown) {
    super(reason === 'password' ? 'The PDF is password-protected' : 'The file could not be opened as a PDF');
    this.name = 'PdfOpenError';
    this.reason = reason;
    this.cause = cause;
  }
}

const INVALID_PDF = new Set(['InvalidPDFException', 'MissingPDFException', 'UnexpectedResponseException']);

function toOpenError(e: unknown): unknown {
  const name = (e as { name?: unknown } | null)?.name;
  if (name === 'PasswordException') return new PdfOpenError('password', e);
  if (typeof name === 'string' && INVALID_PDF.has(name)) return new PdfOpenError('invalid', e);
  return e;
}

export type ExtractOptions = {
  paperId: string;
  onProgress?(page: number, total: number): void;
  renderImages?: boolean;
};

const MIN_TEXT_CHARS = 200;
const DOI = /10\.\d{4,9}\/[^\s"<>]+/;

function canRenderImages(): boolean {
  try {
    return typeof document !== 'undefined' && !!document.createElement('canvas').getContext('2d');
  } catch {
    return false;
  }
}

async function readPage(page: PDFPageProxy): Promise<PdfPageText> {
  const view = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  // Loading the operator list makes pdf.js keep the real font names (e.g. "Helvetica-Bold").
  const fontNames = new Map<string, string>();
  try {
    await page.getOperatorList();
    for (const id of Object.keys(content.styles)) {
      if (page.commonObjs.has(id)) {
        const font = page.commonObjs.get(id) as { name?: string } | undefined;
        if (font?.name) fontNames.set(id, font.name);
      }
    }
  } catch {
    // Without real font names we simply cannot detect bold.
  }
  const items: PdfTextItem[] = [];
  for (const raw of content.items) {
    if (!('str' in raw)) continue;
    const it = raw as TextItem;
    if (!it.str) continue;
    const fontName = fontNames.get(it.fontName) ?? it.fontName;
    items.push({
      str: it.str,
      x: it.transform[4],
      y: it.transform[5],
      w: it.width,
      h: it.height,
      fontName,
      fontSize: Math.hypot(it.transform[2], it.transform[3]),
      bold: /bold|black|semibold/i.test(fontName),
    });
  }
  return { pageNumber: page.pageNumber, width: view.width, height: view.height, items };
}

function walkBlocks(sections: Section[], fn: (b: Block) => void) {
  for (const s of sections) {
    s.blocks.forEach(fn);
    if (s.children) walkBlocks(s.children, fn);
  }
}

export async function extractPdf(
  bytes: ArrayBuffer,
  opts: ExtractOptions,
): Promise<{ doc: ParsedDoc; images: { key: string; blob: Blob }[] }> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)), fontExtraProperties: true, standardFontDataUrl });
  try {
    const pdf = await task.promise.catch((e: unknown) => {
      throw toOpenError(e);
    });
    const proxies: PDFPageProxy[] = [];
    const pages: PdfPageText[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      proxies.push(page);
      pages.push(await readPage(page));
      opts.onProgress?.(n, pdf.numPages);
    }

    const total = pages.reduce((sum, p) => sum + p.items.reduce((s, i) => s + i.str.trim().length, 0), 0);
    if (total < MIN_TEXT_CHARS) throw new PdfNoTextError();

    const layout = layoutToDocument(pages);

    let infoTitle = '';
    try {
      const meta = await pdf.getMetadata();
      const t = (meta.info as { Title?: unknown } | undefined)?.Title;
      if (typeof t === 'string') infoTitle = t.trim();
    } catch {
      // metadata is optional
    }
    const title = infoTitle.length > 10 ? infoTitle : layout.title || '';

    const firstPageText = pages[0].items.map((i) => i.str).join(' ');
    const doi = DOI.exec(firstPageText)?.[0].replace(/[.,]+$/, '');

    const blocksById = new Map<string, Block>();
    walkBlocks(layout.sections, (b) => {
      blocksById.set(b.id, b);
      if ((b.kind === 'figure' || b.kind === 'table') && b.image?.type === 'blob')
        b.image = { type: 'blob', key: b.image.key.replace('__PAPER__', opts.paperId) };
    });

    const images: { key: string; blob: Blob }[] = [];
    if (opts.renderImages ?? canRenderImages()) {
      for (const hit of layout.captions) {
        const block = blocksById.get(hit.blockId);
        if (!block || (block.kind !== 'figure' && block.kind !== 'table') || block.image?.type !== 'blob') continue;
        const idx = hit.pageNumber - 1;
        try {
          const region = captionCropRegion(hit, pages[idx]);
          images.push({ key: block.image.key, blob: await snapshotRegion(proxies[idx], region, 2) });
        } catch {
          // A failed snapshot must not fail the import; the caption is still readable.
        }
      }
    }

    const doc: ParsedDoc = {
      sourceType: 'pdf',
      title,
      authors: layout.authors,
      doi,
      completeness: assessCompleteness(layout.sections),
      sections: layout.sections,
    };
    return { doc, images };
  } finally {
    await task.destroy();
  }
}
