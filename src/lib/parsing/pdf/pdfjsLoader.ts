import type * as PdfjsModule from 'pdfjs-dist';

export type Pdfjs = typeof PdfjsModule;

/** Standard-font data location: only needed (and only available on disk) under Node in tests. */
export const standardFontDataUrl: string | undefined =
  import.meta.env.MODE === 'test' ? `${process.cwd().replace(/\\/g, '/')}/node_modules/pdfjs-dist/standard_fonts/` : undefined;

let cached: Promise<Pdfjs> | null = null;

/**
 * Loads pdf.js for the current environment. The app uses the modern build with a module Web Worker
 * (so PDF parsing stays off the main thread); tests run under Node/jsdom with the legacy build and
 * the worker module installed as pdf.js's in-process "fake worker".
 */
export function loadPdfjs(): Promise<Pdfjs> {
  cached ??= (async () => {
    if (import.meta.env.MODE === 'test') {
      const [lib, worker] = await Promise.all([
        import('pdfjs-dist/legacy/build/pdf.mjs'),
        // @ts-expect-error the worker bundle ships without type declarations
        import('pdfjs-dist/legacy/build/pdf.worker.mjs'),
      ]);
      (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
      return lib as unknown as Pdfjs;
    }
    const lib = await import('pdfjs-dist');
    if (!lib.GlobalWorkerOptions.workerPort) {
      lib.GlobalWorkerOptions.workerPort = new Worker(
        new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url),
        { type: 'module' },
      );
    }
    return lib;
  })();
  return cached;
}
