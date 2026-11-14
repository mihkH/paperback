import { useEffect } from 'react';
import { createStore, del, get } from 'idb-keyval';

const store = createStore('paperback', 'kv');
export const PENDING_SHARE_KEY = 'pending-share';

type ImportInput = { url: string } | { file: File };

/**
 * Handles `?shared=file|url` redirects from the service worker's share-target
 * handler. `run` should be the page's import starter so UI state is shared; it resolves
 * with the imported paper (truthy) on success.
 */
export function useSharedImport(run: (input: ImportInput) => unknown): void {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('shared');
    if (!shared) return;
    const u = params.get('u');
    // Clear synchronously so a StrictMode re-run does not import twice.
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);

    if (shared === 'url' && u) {
      void run({ url: u });
    } else if (shared === 'file') {
      void (async () => {
        try {
          const blob = await get<Blob>(PENDING_SHARE_KEY, store);
          if (!blob) return;
          const file = blob instanceof File ? blob : new File([blob], 'shared.pdf', { type: 'application/pdf' });
          // Keep the shared PDF until it is safely in the library.
          if (await run({ file })) await del(PENDING_SHARE_KEY, store);
        } catch {
          // The import shows its own error; the shared file stays for another try.
        }
      })();
    }
    // Run once on mount only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
