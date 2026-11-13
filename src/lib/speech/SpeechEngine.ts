import type { SpeechItem } from '../parsing/speechText';

export type SpeechErrorCode = 'auth' | 'quota' | 'network' | 'unsupported' | 'unknown';

export class SpeechError extends Error {
  code: SpeechErrorCode;
  constructor(code: SpeechErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SpeechError';
    this.code = code;
  }
}

export type SpeechState = 'playing' | 'paused' | 'loading' | 'idle';

export interface SpeechEngineEvents {
  itemstart(index: number): void;
  end(): void;
  error(e: SpeechError): void;
  statechange(s: SpeechState): void;
}

export interface SpeechEngine {
  /** Must be called from a user gesture the first time. */
  play(items: SpeechItem[], startIndex: number): void;
  pause(): void;
  resume(): void;
  stop(): void;
  skipTo(index: number): void;
  setRate(rate: number): void;
  on<K extends keyof SpeechEngineEvents>(k: K, fn: SpeechEngineEvents[K]): () => void;
  /** Stops playback, removes listeners added to shared elements, and makes the engine inert. */
  dispose(): void;
  readonly kind: 'browser' | 'openai';
}

type Listeners = { [K in keyof SpeechEngineEvents]: Set<SpeechEngineEvents[K]> };

/** Tiny typed event emitter shared by the engines. */
export function createEmitter() {
  const listeners: Listeners = {
    itemstart: new Set(),
    end: new Set(),
    error: new Set(),
    statechange: new Set(),
  };
  return {
    on<K extends keyof SpeechEngineEvents>(k: K, fn: SpeechEngineEvents[K]): () => void {
      listeners[k].add(fn);
      return () => {
        listeners[k].delete(fn);
      };
    },
    emit<K extends keyof SpeechEngineEvents>(k: K, ...args: Parameters<SpeechEngineEvents[K]>): void {
      for (const fn of [...listeners[k]]) (fn as (...a: Parameters<SpeechEngineEvents[K]>) => void)(...args);
    },
  };
}
