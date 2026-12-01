import type { SpeechItem } from '../parsing/speechText';
import { createEmitter, SpeechError, type SpeechEngine, type SpeechState } from './SpeechEngine';
import { releaseWakeLock, requestWakeLock } from './wakeLock';

/** Split into sentences; Chrome cuts off long utterances. */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function createBrowserEngine(opts: { synth?: SpeechSynthesis; voiceName?: string | null } = {}): SpeechEngine {
  const { on, emit } = createEmitter();
  const getSynth = (): SpeechSynthesis | undefined =>
    opts.synth ?? (globalThis as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;

  let queue: string[][] = [];
  let item = 0;
  let sentence = 0;
  let wantPlaying = false;
  let state: SpeechState = 'idle';
  let rate = 1;
  let announced = -1; // last item that fired itemstart
  let disposed = false;
  let voicesReady = false; // voice list checked (or waited for) once
  let gen = 0; // bumped on cancel so stale onend/onerror callbacks are ignored

  const setState = (s: SpeechState) => {
    if (state === s) return;
    state = s;
    emit('statechange', s);
    if (s === 'playing') void requestWakeLock();
    else void releaseWakeLock();
  };

  const cancel = () => {
    gen++;
    getSynth()?.cancel();
  };

  const finish = () => {
    wantPlaying = false;
    queue = [];
    setState('idle');
    emit('end');
  };

  const speakCurrent = () => {
    const synth = getSynth();
    if (!synth) return;
    // Skip items with no speakable sentences.
    while (item < queue.length && sentence >= queue[item].length) {
      item++;
      sentence = 0;
    }
    if (item >= queue.length) {
      finish();
      return;
    }
    const myGen = gen;
    // A fresh page has an empty voice list until `voiceschanged`; speaking now would use the
    // system default voice (often not English) for the first sentence. Wait for it once.
    if (opts.voiceName && !voicesReady && synth.getVoices().length === 0) {
      voicesReady = true;
      // `go` only runs after `timer` is set: from the timeout itself or a later voiceschanged.
      const go = () => {
        synth.removeEventListener?.('voiceschanged', go);
        clearTimeout(timer);
        if (myGen === gen && wantPlaying) speakCurrent();
      };
      const timer = setTimeout(go, 2000);
      synth.addEventListener?.('voiceschanged', go);
      return;
    }
    voicesReady = true;
    const u = new SpeechSynthesisUtterance(queue[item][sentence]);
    u.rate = rate;
    if (opts.voiceName) {
      const voice = synth.getVoices().find((v) => v.name === opts.voiceName);
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang;
      }
    }
    u.onend = () => {
      if (myGen !== gen) return;
      sentence++;
      speakCurrent();
    };
    u.onerror = (e: Event) => {
      if (myGen !== gen) return;
      const code = (e as SpeechSynthesisErrorEvent).error;
      if (code === 'interrupted' || code === 'canceled') return;
      wantPlaying = false;
      emit('error', new SpeechError('unknown', `Speech failed (${code ?? 'unknown'})`));
      setState('paused');
    };
    if (sentence === 0 && announced !== item) {
      announced = item;
      emit('itemstart', item);
    }
    synth.speak(u);
    setState('playing');
  };

  return {
    kind: 'browser',
    on,

    play(items: SpeechItem[], startIndex: number) {
      if (disposed) return;
      const synth = getSynth();
      if (!synth) {
        emit('error', new SpeechError('unsupported', 'Speech synthesis is not available'));
        return;
      }
      cancel();
      queue = items.map((it) => sentences(it.text));
      if (startIndex < 0 || startIndex >= queue.length) return;
      item = startIndex;
      sentence = 0;
      announced = -1;
      wantPlaying = true;
      speakCurrent();
    },

    pause() {
      if (state === 'idle') return;
      wantPlaying = false;
      // cancel() rather than synth.pause(): pause/resume is unreliable on Android.
      cancel();
      setState('paused');
    },

    resume() {
      if (state !== 'paused') return;
      wantPlaying = true;
      speakCurrent();
    },

    stop() {
      wantPlaying = false;
      cancel();
      queue = [];
      setState('idle');
    },

    skipTo(index: number) {
      if (state === 'idle' || index < 0 || index >= queue.length) return;
      cancel();
      item = index;
      sentence = 0;
      announced = -1;
      if (wantPlaying) speakCurrent();
      else {
        announced = index;
        emit('itemstart', index);
      }
    },

    dispose() {
      if (disposed) return;
      this.stop();
      disposed = true;
    },

    setRate(r: number) {
      rate = r;
    },
  };
}
