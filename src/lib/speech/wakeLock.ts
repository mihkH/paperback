// Screen Wake Lock helper. No-op where the API is unsupported.
// Browsers release the lock when the page is hidden, so it is re-acquired
// when the page becomes visible again while still wanted.

let sentinel: WakeLockSentinel | null = null;
let wanted = false;
let listening = false;

const supported = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator && !!navigator.wakeLock;

async function acquire(): Promise<void> {
  if (!supported() || sentinel || document.visibilityState !== 'visible') return;
  try {
    const s = await navigator.wakeLock.request('screen');
    if (!wanted) {
      void s.release();
      return;
    }
    sentinel = s;
    s.addEventListener('release', () => {
      if (sentinel === s) sentinel = null;
    });
  } catch {
    // Denied (e.g. battery saver). Nothing to do.
  }
}

function onVisibility() {
  if (wanted && document.visibilityState === 'visible') void acquire();
}

export async function requestWakeLock(): Promise<void> {
  wanted = true;
  if (!supported()) return;
  if (!listening) {
    document.addEventListener('visibilitychange', onVisibility);
    listening = true;
  }
  await acquire();
}

export async function releaseWakeLock(): Promise<void> {
  wanted = false;
  if (listening) {
    document.removeEventListener('visibilitychange', onVisibility);
    listening = false;
  }
  const s = sentinel;
  sentinel = null;
  if (s) {
    try {
      await s.release();
    } catch {
      // Already released.
    }
  }
}
