import { fetchViaProxy } from '../../lib/net/fetchClient';
import { parseHtml } from '../../lib/parsing/html/parseHtml';
import { normalizeUrl, paperIdFromBytes, paperIdFromUrl } from '../../lib/parsing/ids';
import type { Completeness, LibraryEntry, Paper, ParsedDoc } from '../../lib/parsing/model';
import { paragraphCount } from '../../lib/parsing/model';
import { extractPdf } from '../../lib/parsing/pdf/extractPdf';
import { getPaper, savePaper } from '../../lib/storage/papers';
import { useAccessStore } from '../access/accessStore';
import { useLibraryStore } from '../library/libraryStore';
import { useProgressStore } from '../reader/progressStore';
import { ImportError, toImportError, type ImportStage } from './importErrors';

export { ImportError, importErrorMessage } from './importErrors';
export type { ImportErrorCode, ImportStage } from './importErrors';

type Opts = { force?: boolean; onStage?(s: ImportStage): void };
type Result = { paper: Paper; existed: boolean };
type Images = { key: string; blob: Blob }[];

const RANK: Record<Completeness, number> = { 'abstract-only': 0, partial: 1, full: 2 };

function canRenderImages(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.toBlob === 'function'
  );
}

function isPdf(contentType: string, bytes: ArrayBuffer): boolean {
  if (contentType.toLowerCase().includes('application/pdf')) return true;
  const head = new Uint8Array(bytes, 0, Math.min(5, bytes.byteLength));
  return head.length === 5 && String.fromCharCode(...head) === '%PDF-';
}

function detectCharset(contentType: string, bytes: ArrayBuffer): string {
  const fromHeader = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType);
  if (fromHeader) return fromHeader[1];
  const head = new TextDecoder('latin1').decode(new Uint8Array(bytes, 0, Math.min(2048, bytes.byteLength)));
  const meta = /<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i.exec(head);
  return meta ? meta[1] : 'utf-8';
}

function decodeHtml(contentType: string, bytes: ArrayBuffer): string {
  const label = detectCharset(contentType, bytes);
  let decoder: TextDecoder;
  try {
    decoder = new TextDecoder(label);
  } catch {
    decoder = new TextDecoder('utf-8');
  }
  return decoder.decode(bytes);
}

function titleFromUrl(finalUrl: string): string {
  try {
    const segs = new URL(finalUrl).pathname.split('/').filter(Boolean);
    const last = segs[segs.length - 1];
    if (!last) return '';
    try {
      return decodeURIComponent(last);
    } catch {
      return last;
    }
  } catch {
    return '';
  }
}

function titleFromFile(name: string | undefined): string {
  return (name ?? '').replace(/\.pdf$/i, '').trim();
}

async function readBytes(file: Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as ArrayBuffer);
    r.onerror = () => reject(r.error);
    r.readAsArrayBuffer(file);
  });
}

type Source = { origin: 'url'; url: string } | { origin: 'upload'; fileName?: string };

async function finish(
  id: string,
  doc: ParsedDoc,
  images: Images,
  source: Source,
  fallbackTitle: string,
  existing: Paper | undefined,
  onStage?: (s: ImportStage) => void,
): Promise<Result> {
  const parsed: ParsedDoc = { ...doc };
  delete parsed.pdfUrl;
  const now = new Date().toISOString();
  const paper: Paper = {
    ...parsed,
    id,
    origin: source.origin,
    ...(source.origin === 'url' ? { url: source.url } : source.fileName ? { fileName: source.fileName } : {}),
    title: parsed.title.trim() || fallbackTitle.trim() || 'Untitled paper',
    importedAt: existing?.importedAt ?? now,
    lastOpenedAt: now,
  };
  if (paragraphCount(paper) === 0) throw new ImportError('not_a_paper');

  onStage?.('saving');
  try {
    await savePaper(paper, images);
  } catch (e) {
    throw toImportError(e);
  }
  if (existing) useProgressStore.getState().clear(id);
  const entry: LibraryEntry = {
    id,
    title: paper.title,
    origin: paper.origin,
    sourceType: paper.sourceType,
    completeness: paper.completeness,
    ...(paper.url ? { url: paper.url } : {}),
    ...(paper.fileName ? { fileName: paper.fileName } : {}),
    importedAt: paper.importedAt,
    lastOpenedAt: paper.lastOpenedAt,
    progressPct: 0,
  };
  useLibraryStore.getState().upsert(entry);
  return { paper, existed: false };
}

export async function importFromUrl(url: string, opts: Opts = {}): Promise<Result> {
  try {
    const normalized = normalizeUrl(url);
    const id = await paperIdFromUrl(normalized);
    const existing = await getPaper(id);
    if (existing && !opts.force) return { paper: existing, existed: true };

    const code = useAccessStore.getState().code;
    if (!code) throw new ImportError('needs_code');

    opts.onStage?.('fetching');
    const res = await fetchViaProxy(normalized, code);

    opts.onStage?.('parsing');
    let doc: ParsedDoc;
    let images: Images = [];
    if (isPdf(res.contentType, res.bytes)) {
      ({ doc, images } = await extractPdf(res.bytes, { paperId: id, renderImages: canRenderImages() }));
    } else {
      doc = parseHtml(decodeHtml(res.contentType, res.bytes), res.finalUrl);
      if (doc.completeness !== 'full' && doc.pdfUrl) {
        try {
          opts.onStage?.('fetching');
          const pdfRes = await fetchViaProxy(doc.pdfUrl, code);
          opts.onStage?.('parsing');
          const pdf = await extractPdf(pdfRes.bytes, { paperId: id, renderImages: canRenderImages() });
          if (RANK[pdf.doc.completeness] > RANK[doc.completeness]) {
            doc = pdf.doc;
            images = pdf.images;
          }
        } catch {
          // The PDF is a bonus: keep the HTML result.
          opts.onStage?.('parsing');
        }
      }
    }
    return await finish(id, doc, images, { origin: 'url', url: normalized }, titleFromUrl(res.finalUrl), existing, opts.onStage);
  } catch (e) {
    throw toImportError(e);
  }
}

export async function importFromFile(
  file: File | Blob,
  opts: Opts & { fileName?: string } = {},
): Promise<Result> {
  try {
    const bytes = await readBytes(file);
    const id = await paperIdFromBytes(bytes);
    const existing = await getPaper(id);
    if (existing && !opts.force) return { paper: existing, existed: true };

    const fileName = opts.fileName ?? (file as File).name ?? undefined;
    opts.onStage?.('parsing');
    const { doc, images } = await extractPdf(bytes, { paperId: id, renderImages: canRenderImages() });
    return await finish(id, doc, images, { origin: 'upload', fileName }, titleFromFile(fileName), existing, opts.onStage);
  } catch (e) {
    throw toImportError(e);
  }
}
