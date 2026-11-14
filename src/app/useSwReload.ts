import { useEffect } from 'react';
import { useImportActivity } from '../features/import/importActivity';
import { usePlayerStore } from '../features/player/playerStore';

const defaultReload = () => window.location.reload();

/**
 * A new service worker activates on its own (skipWaiting + clients.claim) and drops the old
 * precache, so this page's lazy chunks may be gone. Reload once it takes control, but only
 * while the player is idle and no import runs; otherwise wait until both are idle.
 * Mount once.
 */
export function useSwReload(reload: () => void = defaultReload): void {
  useEffect(() => {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    // The first install also fires controllerchange; that page is already current.
    if (!sw || !sw.controller) return;

    let pending = false;
    let done = false;
    const idle = () => usePlayerStore.getState().status === 'idle' && useImportActivity.getState().running === 0;
    const tryReload = () => {
      if (!pending || done || !idle()) return;
      done = true;
      reload();
    };
    const onControllerChange = () => {
      pending = true;
      tryReload();
    };

    sw.addEventListener('controllerchange', onControllerChange);
    const offPlayer = usePlayerStore.subscribe(tryReload);
    const offImport = useImportActivity.subscribe(tryReload);
    return () => {
      sw.removeEventListener('controllerchange', onControllerChange);
      offPlayer();
      offImport();
    };
  }, [reload]);
}
