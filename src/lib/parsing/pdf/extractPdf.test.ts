import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Block, Section } from '../model';
import { extractPdf, PdfNoTextError, PdfOpenError } from './extractPdf';

const load = (name: string): ArrayBuffer => {
  const buf = readFileSync(resolve(process.cwd(), 'src/test/fixtures/pdf', name));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
};

const flat = (sections: Section[]): Section[] => sections.flatMap((s) => [s, ...flat(s.children ?? [])]);

describe('extractPdf', () => {
  it('extracts structure from a two-column PDF', async () => {
    const onProgress = vi.fn();
    const { doc, images } = await extractPdf(load('two-column.pdf'), {
      paperId: 'p1',
      renderImages: false,
      onProgress,
    });
    expect(doc.sourceType).toBe('pdf');
    expect(doc.title).toBe('Structured Extraction for Listening to Scientific Papers');
    const sections = flat(doc.sections);
    expect(sections.length).toBeGreaterThanOrEqual(3);
    expect(sections.some((s) => /Introduction/.test(s.heading))).toBe(true);
    const figures = sections.flatMap((s) => s.blocks).filter((b): b is Extract<Block, { kind: 'figure' }> => b.kind === 'figure');
    expect(figures).toHaveLength(1);
    expect(figures[0].image).toEqual({ type: 'blob', key: `img:p1:${figures[0].id}` });
    expect(images).toEqual([]);
    expect(onProgress).toHaveBeenLastCalledWith(2, 2);
  });

  it('crops a left-column figure to its column, between the previous text and the caption', async () => {
    const { doc } = await extractPdf(load('two-column.pdf'), { paperId: 'p1', renderImages: false });
    expect(doc.completeness).toBeDefined();
    // Re-derive geometry from the same fixture through the layout path.
    const { loadPdfjs, standardFontDataUrl } = await import('./pdfjsLoader');
    const { layoutToDocument } = await import('./layout');
    const { captionCropRegion } = await import('./snapshot');
    const pdfjs = await loadPdfjs();
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(load('two-column.pdf')), standardFontDataUrl }).promise;
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const p = await pdf.getPage(n);
      const v = p.getViewport({ scale: 1 });
      const tc = await p.getTextContent();
      pages.push({
        pageNumber: n,
        width: v.width,
        height: v.height,
        items: tc.items
          .filter((i): i is (typeof tc.items)[0] & { str: string } => 'str' in i && !!i.str)
          .map((i) => {
            const t = (i as unknown as { transform: number[]; width: number; height: number });
            return {
              str: (i as { str: string }).str,
              x: t.transform[4],
              y: t.transform[5],
              w: t.width,
              h: t.height,
              fontName: '',
              fontSize: Math.hypot(t.transform[2], t.transform[3]),
              bold: false,
            };
          }),
      });
    }
    const hit = layoutToDocument(pages).captions[0];
    const region = captionCropRegion(hit, pages[hit.pageNumber - 1]);
    expect(region.x).toBeLessThan(60);
    expect(region.x + region.w).toBeLessThan(306); // stays inside the left column
    expect(region.y).toBeGreaterThanOrEqual(hit.bbox.y + hit.bbox.h);
    expect(region.h).toBeGreaterThan(100); // covers the 150pt drawn rectangle
  });

  it('rejects a PDF with no text layer', async () => {
    await expect(extractPdf(load('scanned.pdf'), { paperId: 'p2', renderImages: false })).rejects.toBeInstanceOf(
      PdfNoTextError,
    );
  });

  it('rejects a non-PDF file with PdfOpenError("invalid")', async () => {
    const bytes = new TextEncoder().encode('<html>not a pdf</html>'.repeat(20)).buffer as ArrayBuffer;
    const err = await extractPdf(bytes, { paperId: 'p3', renderImages: false }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PdfOpenError);
    expect((err as PdfOpenError).reason).toBe('invalid');
  });
});

describe('extractPdf open failures (mocked pdf.js)', () => {
  afterEach(() => {
    vi.doUnmock('./pdfjsLoader');
    vi.resetModules();
  });

  const withOpenFailure = async (name: string) => {
    vi.resetModules();
    const destroy = vi.fn(async () => undefined);
    const failure = Object.assign(new Error(name), { name });
    vi.doMock('./pdfjsLoader', () => ({
      standardFontDataUrl: undefined,
      loadPdfjs: async () => ({ getDocument: () => ({ promise: Promise.reject(failure), destroy }) }),
    }));
    const mod = await import('./extractPdf');
    const err = await mod.extractPdf(new ArrayBuffer(8), { paperId: 'p', renderImages: false }).catch((e) => e);
    return { err: err as { name: string; reason?: string }, destroy };
  };

  it.each([
    ['PasswordException', 'password'],
    ['InvalidPDFException', 'invalid'],
    ['MissingPDFException', 'invalid'],
    ['UnexpectedResponseException', 'invalid'],
  ])('maps %s to PdfOpenError(%s) and destroys the loading task', async (name, reason) => {
    const { err, destroy } = await withOpenFailure(name);
    expect(err).toMatchObject({ name: 'PdfOpenError', reason });
    expect(destroy).toHaveBeenCalled();
  });

  it('passes other errors through but still destroys the task', async () => {
    const { err, destroy } = await withOpenFailure('AbortException');
    expect(err.name).toBe('AbortException');
    expect(destroy).toHaveBeenCalled();
  });
});
