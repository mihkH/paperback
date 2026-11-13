// Media Session (lock-screen / headphone controls). No-op where unsupported.

export type MediaHandlers = {
  play(): void;
  pause(): void;
  previoustrack(): void;
  nexttrack(): void;
};

const session = (): MediaSession | null =>
  typeof navigator !== 'undefined' && 'mediaSession' in navigator ? navigator.mediaSession : null;

export function setMediaPlaybackState(state: MediaSessionPlaybackState): void {
  const ms = session();
  if (ms) ms.playbackState = state;
}

/**
 * Sets metadata and action handlers. Call again after each audio source swap
 * (iOS can drop the handlers). `state` defaults to 'playing'.
 */
export function setMediaSession(
  meta: { title: string; artist: string; album?: string },
  handlers: MediaHandlers,
  state: MediaSessionPlaybackState = 'playing',
): void {
  const ms = session();
  if (!ms) return;
  if (typeof MediaMetadata !== 'undefined') {
    ms.metadata = new MediaMetadata({ title: meta.title, artist: meta.artist, album: meta.album ?? '' });
  }
  for (const action of ['play', 'pause', 'previoustrack', 'nexttrack'] as const) {
    try {
      ms.setActionHandler(action, () => handlers[action]());
    } catch {
      // Action not supported by this browser.
    }
  }
  ms.playbackState = state;
}
