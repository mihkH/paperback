import { describe, expect, it } from 'vitest';
import { PdfOpenError } from '../../lib/parsing/pdf/extractPdf';
import { importErrorMessage, toImportError } from './importErrors';

describe('toImportError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x.app/assets/pdf-abc123.js',
    'Importing a module script failed.',
  ])('maps a stale lazy chunk (%s) to app_updated', (message) => {
    const e = toImportError(new TypeError(message));
    expect(e.code).toBe('app_updated');
    expect(e.offerUpload).toBe(false);
    expect(importErrorMessage(e)).toBe('Paperback was updated. Reload the page and try again.');
  });

  it('keeps other TypeErrors as network errors', () => {
    expect(toImportError(new TypeError('Failed to fetch')).code).toBe('network');
  });

  it('maps an unopenable PDF to bad_pdf', () => {
    const e = toImportError(new PdfOpenError('invalid'));
    expect(e.code).toBe('bad_pdf');
    expect(e.offerUpload).toBe(false);
    expect(importErrorMessage(e)).toBe("This file couldn't be opened as a PDF.");
  });

  it('maps a password-protected PDF to pdf_password', () => {
    const e = toImportError(new PdfOpenError('password'));
    expect(e.code).toBe('pdf_password');
    expect(e.offerUpload).toBe(false);
    expect(importErrorMessage(e)).toBe('This PDF is password-protected. Remove the password and try again.');
  });
});
