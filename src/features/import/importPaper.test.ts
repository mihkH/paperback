import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FetchError } from '../../lib/net/fetchClient';
import type { ParsedDoc } from '../../lib/parsing/model';
import { PdfNoTextError } from '../../lib/parsing/pdf/extractPdf';
import { StorageFullError, getPaper } from '../../lib/storage/papers';
import { useAccessStore } from '../access/accessStore';
import { useLibraryStore } from '../library/libraryStore';
import { useProgressStore } from '../reader/progressStore';
import { ImportError, importErrorMessage } from './importErrors';
import { importFromFile, importFromUrl } from './importPaper';

vi.mock('../../lib/net/fetchClient', async (orig) => ({
  ...(await orig<typeof import('../../lib/net/fetchClient')>()),
  fetchViaProxy: vi.fn(),
}));
vi.mock('../../lib/parsing/html/parseHtml', () => ({ parseHtml: vi.fn() }));
vi.mock('../../lib/parsing/pdf/extractPdf', async (orig) => ({
  ...(await orig<typeof import('../../lib/parsing/pdf/extractPdf')>()),
  extractPdf: vi.fn(),
}));
vi.mock('../../lib/storage/papers', async (orig) => ({
  ...(await orig<typeof import('../../lib/storage/papers')>()),
  savePaper: vi.fn(),
}));

const { fetchViaProxy } = await import('../../lib/net/fetchClient');
const { parseHtml } = await import('../../lib/parsing/html/parseHtml');
const { extractPdf } = await import('../../lib/parsing/pdf/extractPdf');
const papers = await import('../../lib/storage/papers');
const realSave = (await vi.importActual<typeof import('../../lib/storage/papers')>('../../lib/storage/papers'))
  .savePaper;

const doc = (over: Partial<ParsedDoc> = {}): ParsedDoc => ({
  sourceType: 'html',
  title: 'A Paper',
  authors: ['A. Author'],
  completeness: 'full',
  sections: [
    { id: 's1', heading: 'Intro', level: 1, blocks: [{ kind: 'paragraph', id: 'p1', text: 'Hello world.' }] },
  ],
  ...over,
});

const html = (s = '<html></html>') => ({
  bytes: new TextEncoder().encode(s).buffer as ArrayBuffer,
  contentType: 'text/html; charset=utf-8',
  finalUrl: 'https://example.org/final/paper-x',
});

beforeEach(async () => {
  await papers.clearAllPapers();
  vi.clearAllMocks();
  vi.mocked(papers.savePaper).mockImplementation(realSave);
  useAccessStore.setState({ code: 'abc' });
  useLibraryStore.setState({ entries: [] });
  vi.mocked(fetchViaProxy).mockResolvedValue(html());
  vi.mocked(parseHtml).mockReturnValue(doc());
});

describe('importFromUrl', () => {
  it('saves a paper and a library entry, then reports existed on repeat without fetching', async () => {
    const stages: string[] = [];
    const r = await importFromUrl('https://example.org/a?utm_source=x', { onStage: (s) => stages.push(s) });
    expect(r.existed).toBe(false);
    expect(r.paper.origin).toBe('url');
    expect(r.paper.url).toBe('https://example.org/a');
    expect(stages).toEqual(['fetching', 'parsing', 'saving']);
    expect(await getPaper(r.paper.id)).toBeDefined();
    expect(useLibraryStore.getState().entries).toHaveLength(1);
    expect(useLibraryStore.getState().entries[0]).toMatchObject({ id: r.paper.id, progressPct: 0 });

    vi.mocked(fetchViaProxy).mockClear();
    const again = await importFromUrl('https://example.org/a');
    expect(again.existed).toBe(true);
    expect(fetchViaProxy).not.toHaveBeenCalled();

    const forced = await importFromUrl('https://example.org/a', { force: true });
    expect(fetchViaProxy).toHaveBeenCalledTimes(1);
    expect(forced.existed).toBe(false);
    expect(forced.paper.importedAt).toBe(r.paper.importedAt);
  });

  it('force resets progress', async () => {
    const r = await importFromUrl('https://example.org/a');
    useProgressStore.getState().set(r.paper.id, 'p1');
    await importFromUrl('https://example.org/a', { force: true });
    expect(useProgressStore.getState().get(r.paper.id)).toBeUndefined();
  });

  it('prefers a fuller PDF found via pdfUrl and keeps the original page url', async () => {
    vi.mocked(parseHtml).mockReturnValue(doc({ completeness: 'abstract-only', pdfUrl: 'https://example.org/p.pdf' }));
    vi.mocked(fetchViaProxy)
      .mockResolvedValueOnce(html())
      .mockResolvedValueOnce({
        bytes: new TextEncoder().encode('%PDF-1.7').buffer as ArrayBuffer,
        contentType: 'application/pdf',
        finalUrl: 'https://example.org/p.pdf',
      });
    vi.mocked(extractPdf).mockResolvedValue({ doc: doc({ sourceType: 'pdf', completeness: 'full' }), images: [] });
    const r = await importFromUrl('https://example.org/page');
    expect(r.paper.sourceType).toBe('pdf');
    expect(r.paper.completeness).toBe('full');
    expect(r.paper.url).toBe('https://example.org/page');
  });

  it('keeps the HTML result when the pdfUrl fetch fails', async () => {
    vi.mocked(parseHtml).mockReturnValue(doc({ completeness: 'partial', pdfUrl: 'https://example.org/p.pdf' }));
    vi.mocked(fetchViaProxy).mockResolvedValueOnce(html()).mockRejectedValueOnce(new FetchError('timeout'));
    const r = await importFromUrl('https://example.org/page');
    expect(r.paper.sourceType).toBe('html');
  });

  it('maps upstream 403 to blocked with offerUpload', async () => {
    vi.mocked(fetchViaProxy).mockRejectedValue(new FetchError('upstream_status', 403));
    const e = await importFromUrl('https://example.org/x').catch((err) => err);
    expect(e).toBeInstanceOf(ImportError);
    expect(e.code).toBe('blocked');
    expect(e.offerUpload).toBe(true);
  });

  it('maps unauthorized to needs_code, and a missing code throws before fetching', async () => {
    vi.mocked(fetchViaProxy).mockRejectedValue(new FetchError('unauthorized'));
    await expect(importFromUrl('https://example.org/x')).rejects.toMatchObject({ code: 'needs_code' });
    vi.mocked(fetchViaProxy).mockClear();
    useAccessStore.setState({ code: null });
    await expect(importFromUrl('https://example.org/x')).rejects.toMatchObject({ code: 'needs_code' });
    expect(fetchViaProxy).not.toHaveBeenCalled();
  });

  it('maps storage failure to storage_full and leaves no library entry', async () => {
    vi.mocked(papers.savePaper).mockRejectedValue(new StorageFullError());
    await expect(importFromUrl('https://example.org/x')).rejects.toMatchObject({ code: 'storage_full' });
    expect(useLibraryStore.getState().entries).toHaveLength(0);
  });

  it('rejects a paper with no paragraphs as not_a_paper', async () => {
    vi.mocked(parseHtml).mockReturnValue(doc({ sections: [] }));
    await expect(importFromUrl('https://example.org/x')).rejects.toMatchObject({
      code: 'not_a_paper',
      offerUpload: true,
    });
  });

  it('maps a scanned PDF to no_text', async () => {
    vi.mocked(fetchViaProxy).mockResolvedValue({
      bytes: new TextEncoder().encode('%PDF-1.4').buffer as ArrayBuffer,
      contentType: 'application/octet-stream',
      finalUrl: 'https://example.org/s.pdf',
    });
    vi.mocked(extractPdf).mockRejectedValue(new PdfNoTextError());
    await expect(importFromUrl('https://example.org/s.pdf')).rejects.toMatchObject({ code: 'no_text' });
  });

  it('falls back to the url path segment for an empty title', async () => {
    vi.mocked(parseHtml).mockReturnValue(doc({ title: '' }));
    const r = await importFromUrl('https://example.org/a');
    expect(r.paper.title).toBe('paper-x');
  });

  it('decodes using the meta charset', async () => {
    vi.mocked(fetchViaProxy).mockResolvedValue({
      bytes: Uint8Array.from([...'<meta charset="iso-8859-1">'].map((c) => c.charCodeAt(0)).concat([0xe9])).buffer,
      contentType: 'text/html',
      finalUrl: 'https://example.org/a',
    });
    await importFromUrl('https://example.org/a');
    expect(vi.mocked(parseHtml).mock.calls[0][0].endsWith('é')).toBe(true);
  });
});

describe('importFromFile', () => {
  const pdfBlob = () => new Blob([new TextEncoder().encode('%PDF-1.7 content')], { type: 'application/pdf' });

  it('imports an upload once and reports existed the second time', async () => {
    vi.mocked(extractPdf).mockResolvedValue({ doc: doc({ sourceType: 'pdf', title: '' }), images: [] });
    const first = await importFromFile(pdfBlob(), { fileName: 'My Paper.pdf' });
    expect(first.existed).toBe(false);
    expect(first.paper.origin).toBe('upload');
    expect(first.paper.fileName).toBe('My Paper.pdf');
    expect(first.paper.title).toBe('My Paper');
    const second = await importFromFile(pdfBlob(), { fileName: 'My Paper.pdf' });
    expect(second.existed).toBe(true);
    expect(extractPdf).toHaveBeenCalledTimes(1);
  });
});

describe('importErrorMessage', () => {
  it('returns the plain-language sentence', () => {
    expect(importErrorMessage(new ImportError('needs_code'))).toBe('Enter your access code to import from links.');
  });
});
