import { splitForTts, type SpeechItem } from '../parsing/speechText';
import { createEmitter, SpeechError, type SpeechEngine, type SpeechErrorCode, type SpeechState } from './SpeechEngine';

const ENDPOINT = 'https://api.openai.com/v1/audio/speech';
const MODEL = 'gpt-4o-mini-tts';
const MAX_LIVE_URLS = 3;

/** One TTS request: a `splitForTts` chunk of an item. */
type Segment = { item: number; text: string };
type Slot = { controller: AbortController; promise: Promise<string>; url?: string };

function statusCode(status: number): SpeechErrorCode {
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'quota';
  return 'unknown';
}

/** A short silent WAV, played synchronously inside the user gesture to unlock the element (iOS). */
function silentWav(): string {
  const samples = 800; // 0.1 s at 8 kHz, 8-bit mono
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (off: number, s: string) => [...s].forEach((c, i) => view.setUint8(off + i, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  ascii(36, 'data');
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

export function createOpenAIEngine(opts: {
  apiKey: string;
  voice: string;
  audio?: HTMLAudioElement;
  fetchImpl?: typeof fetch;
}): SpeechEngine {
  const audio = opts.audio ?? new Audio();
  const doFetch: typeof fetch = opts.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  const { on, emit } = createEmitter();

  let segments: Segment[] = [];
  let firstSegOfItem: number[] = [];
  let cursor = -1;
  let ready = false; // the audio element holds the audio for `cursor`
  let wantPlaying = false;
  let pendingAnnounce = false;
  let unlocked = false;
  let state: SpeechState = 'idle';
  let disposed = false;
  let rate = 1;
  let gen = 0; // bumped whenever in-flight work must be ignored
  const slots = new Map<number, Slot>();
  const liveUrls: string[] = [];

  const setState = (s: SpeechState) => {
    if (state === s) return;
    state = s;
    emit('statechange', s);
  };

  const revoke = (url: string) => {
    const i = liveUrls.indexOf(url);
    if (i >= 0) liveUrls.splice(i, 1);
    URL.revokeObjectURL(url);
  };

  const releaseSlot = (seg: number) => {
    const slot = slots.get(seg);
    if (!slot) return;
    slot.controller.abort();
    if (slot.url) revoke(slot.url);
    slots.delete(seg);
  };

  /** Keep only the current and next segment. */
  const prune = (seg: number) => {
    for (const key of [...slots.keys()]) if (key !== seg && key !== seg + 1) releaseSlot(key);
    while (liveUrls.length > MAX_LIVE_URLS) revoke(liveUrls[0]);
  };

  const fetchSegment = (seg: number): Slot => {
    const controller = new AbortController();
    const slot: Slot = { controller, promise: Promise.resolve('') };
    slot.promise = (async () => {
      let res: Response;
      try {
        res = await doFetch(ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: MODEL, voice: opts.voice, input: segments[seg].text, response_format: 'mp3' }),
          signal: controller.signal,
        });
      } catch {
        throw new SpeechError('network', 'Network request failed');
      }
      if (!res.ok) throw new SpeechError(statusCode(res.status), `TTS request failed (${res.status})`);
      let blob: Blob;
      try {
        blob = await res.blob();
      } catch {
        throw new SpeechError('network', 'Network request failed');
      }
      if (controller.signal.aborted) throw new SpeechError('unknown', 'Aborted');
      const url = URL.createObjectURL(blob);
      slot.url = url;
      liveUrls.push(url);
      return url;
    })();
    // A failed prefetch only surfaces once playback reaches it.
    slot.promise.catch(() => {});
    slots.set(seg, slot);
    return slot;
  };

  const ensureSlot = (seg: number) => slots.get(seg) ?? fetchSegment(seg);

  const fail = (seg: number, err: unknown) => {
    releaseSlot(seg);
    ready = false;
    wantPlaying = false;
    emit('error', err instanceof SpeechError ? err : new SpeechError('unknown', String(err)));
    setState('paused');
  };

  const playAudio = (myGen: number) => {
    setState('playing');
    audio.play().catch((e: unknown) => {
      if (myGen !== gen || (e instanceof DOMException && e.name === 'AbortError')) return;
      fail(cursor, new SpeechError('unknown', 'Playback was blocked'));
    });
  };

  const begin = (seg: number, url: string, myGen: number) => {
    audio.src = url;
    audio.defaultPlaybackRate = rate;
    audio.playbackRate = rate;
    ready = true;
    prune(seg);
    if (pendingAnnounce) {
      pendingAnnounce = false;
      emit('itemstart', segments[seg].item);
    }
    if (seg + 1 < segments.length) ensureSlot(seg + 1);
    if (wantPlaying) playAudio(myGen);
    else setState('paused');
  };

  const startSegment = (seg: number) => {
    const myGen = ++gen;
    cursor = seg;
    ready = false;
    prune(seg);
    const slot = ensureSlot(seg);
    if (slot.url) {
      // Already prefetched: swap synchronously (inside the `ended` handler on iOS).
      begin(seg, slot.url, myGen);
      return;
    }
    setState('loading');
    slot.promise.then(
      (url) => {
        if (myGen === gen) begin(seg, url, myGen);
      },
      (err: unknown) => {
        if (myGen === gen) fail(seg, err);
      },
    );
  };

  const releaseAll = () => {
    gen++;
    for (const key of [...slots.keys()]) releaseSlot(key);
    for (const url of [...liveUrls]) revoke(url);
    ready = false;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  };

  const onEnded = () => {
    if (disposed || !ready) return;
    const next = cursor + 1;
    if (next >= segments.length) {
      wantPlaying = false;
      releaseAll();
      segments = [];
      cursor = -1;
      setState('idle');
      emit('end');
      return;
    }
    if (segments[next].item !== segments[cursor].item) pendingAnnounce = true;
    startSegment(next);
  };

  const onError = () => {
    if (disposed) return;
    if (ready && state !== 'idle') fail(cursor, new SpeechError('unknown', 'Audio could not be played'));
  };

  // The OS can pause the element itself (audio focus loss, headphones unplugged).
  const onPause = () => {
    if (disposed) return;
    // `pause` is dispatched async; skip it if we already moved on and called play() again.
    if (ready && wantPlaying && audio.paused && !audio.ended) {
      wantPlaying = false;
      setState('paused');
    }
  };

  audio.addEventListener('ended', onEnded);
  audio.addEventListener('error', onError);
  audio.addEventListener('pause', onPause);

  return {
    kind: 'openai',
    on,

    play(items: SpeechItem[], startIndex: number) {
      if (disposed) return;
      releaseAll();
      segments = [];
      firstSegOfItem = [];
      items.forEach((it, item) => {
        firstSegOfItem.push(segments.length);
        for (const text of splitForTts(it.text)) segments.push({ item, text });
      });
      if (startIndex < 0 || startIndex >= items.length) return;
      const seg = firstSegOfItem[startIndex];
      if (seg >= segments.length) return;
      if (!unlocked) {
        unlocked = true;
        audio.src = silentWav();
        audio.play().catch(() => {});
      }
      wantPlaying = true;
      pendingAnnounce = true;
      startSegment(seg);
    },

    pause() {
      wantPlaying = false;
      if (state === 'idle') return;
      audio.pause();
      setState('paused');
    },

    resume() {
      if (state === 'idle' || cursor < 0) return;
      wantPlaying = true;
      if (state === 'loading') return;
      if (ready) playAudio(gen);
      else startSegment(cursor);
    },

    stop() {
      wantPlaying = false;
      releaseAll();
      segments = [];
      cursor = -1;
      setState('idle');
    },

    skipTo(index: number) {
      if (cursor < 0 || index < 0 || index >= firstSegOfItem.length) return;
      const seg = firstSegOfItem[index];
      if (seg >= segments.length) return;
      audio.pause();
      pendingAnnounce = true;
      if (wantPlaying) {
        startSegment(seg);
        return;
      }
      // Paused: move the cursor without fetching; resume() loads it.
      gen++;
      cursor = seg;
      ready = false;
      prune(seg);
      pendingAnnounce = false;
      emit('itemstart', index);
      setState('paused');
    },

    dispose() {
      if (disposed) return;
      this.stop();
      disposed = true;
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('pause', onPause);
    },

    setRate(r: number) {
      rate = r;
      audio.defaultPlaybackRate = r;
      audio.playbackRate = r;
    },
  };
}
