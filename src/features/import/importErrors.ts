import { FetchError } from '../../lib/net/fetchClient';
import { PdfNoTextError, PdfOpenError } from '../../lib/parsing/pdf/extractPdf';
import { StorageFullError } from '../../lib/storage/papers';

export type ImportStage = 'fetching' | 'parsing' | 'saving';

export type ImportErrorCode =
  | 'needs_code'
  | 'blocked'
  | 'not_found'
  | 'unsupported'
  | 'no_text'
  | 'not_a_paper'
  | 'too_large'
  | 'network'
  | 'storage_full'
  | 'rate_limited'
  | 'app_updated'
  | 'bad_pdf'
  | 'pdf_password';

const OFFER_UPLOAD: readonly ImportErrorCode[] = ['blocked', 'not_found', 'network', 'not_a_paper'];

export class ImportError extends Error {
  readonly code: ImportErrorCode;
  readonly offerUpload: boolean;
  readonly cause?: unknown;
  constructor(code: ImportErrorCode, cause?: unknown) {
    super(code);
    this.cause = cause;
    this.name = 'ImportError';
    this.code = code;
    this.offerUpload = OFFER_UPLOAD.includes(code);
  }
}

const MESSAGES: Record<ImportErrorCode, string> = {
  needs_code: 'Enter your access code to import from links.',
  blocked:
    'This site blocked automated access. Open the link in your browser, download the PDF there, then upload it here.',
  not_found: "That page wasn't found.",
  unsupported: "That link isn't a web page or PDF.",
  no_text: 'This PDF has no readable text (it may be a scan).',
  not_a_paper: "This doesn't look like a paper.",
  too_large: 'That file is too large (over 30 MB).',
  network: "Couldn't reach that site. Check your connection and try again.",
  storage_full: 'Your device storage is full. Remove some papers from your library and try again.',
  rate_limited: 'Too many imports in a short time. Wait a minute and try again.',
  app_updated: 'Paperback was updated. Reload the page and try again.',
  bad_pdf: "This file couldn't be opened as a PDF.",
  pdf_password: 'This PDF is password-protected. Remove the password and try again.',
};

// A lazy chunk from the previous deploy is gone (Chrome/Firefox wording, then Safari's).
const STALE_CHUNK = /Failed to fetch dynamically imported module|Importing a module script failed/;

export function importErrorMessage(e: ImportError): string {
  return MESSAGES[e.code];
}

/** Maps any thrown value onto an ImportError. */
export function toImportError(e: unknown): ImportError {
  if (e instanceof ImportError) return e;
  if (e instanceof PdfNoTextError) return new ImportError('no_text', e);
  if (e instanceof StorageFullError) return new ImportError('storage_full', e);
  if (e instanceof PdfOpenError) return new ImportError(e.reason === 'password' ? 'pdf_password' : 'bad_pdf', e);
  if (e instanceof TypeError && STALE_CHUNK.test(e.message)) return new ImportError('app_updated', e);
  if (e instanceof FetchError) {
    switch (e.code) {
      case 'unauthorized':
        return new ImportError('needs_code', e);
      case 'blocked_address':
        return new ImportError('blocked', e);
      case 'upstream_status': {
        const s = e.upstreamStatus;
        if (s === 401 || s === 402 || s === 403 || s === 451) return new ImportError('blocked', e);
        if (s === 404) return new ImportError('not_found', e);
        return new ImportError('network', e);
      }
      case 'unsupported_type':
        return new ImportError('unsupported', e);
      case 'too_large':
        return new ImportError('too_large', e);
      case 'rate_limited':
        return new ImportError('rate_limited', e);
      default:
        return new ImportError('network', e);
    }
  }
  return new ImportError('network', e);
}
