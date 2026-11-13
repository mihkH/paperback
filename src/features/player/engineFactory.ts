import { createBrowserEngine } from '../../lib/speech/browserEngine';
import { createOpenAIEngine } from '../../lib/speech/openaiEngine';
import type { SpeechEngine } from '../../lib/speech/SpeechEngine';
import { useSettingsStore } from '../settings/settingsStore';

let audioEl: HTMLAudioElement | null = null;
/** One persistent element for every OpenAI engine (spec 8.13). */
function sharedAudio(): HTMLAudioElement {
  if (!audioEl) audioEl = document.createElement('audio');
  return audioEl;
}

let testBuilder: (() => SpeechEngine) | null = null;
let current: { key: string; engine: SpeechEngine } | null = null;
const replaceListeners = new Set<() => void>();

/** Called just before the cached engine is disposed and replaced. */
export function onEngineReplace(fn: () => void): () => void {
  replaceListeners.add(fn);
  return () => {
    replaceListeners.delete(fn);
  };
}

function dispose(): void {
  if (!current) return;
  for (const fn of [...replaceListeners]) fn();
  current.engine.dispose();
  current = null;
}

function currentKey(): { key: string; useOpenAI: boolean } {
  const s = useSettingsStore.getState();
  const useOpenAI = s.engine === 'openai' && !!s.openaiKey;
  const key = useOpenAI
    ? JSON.stringify(['openai', s.openaiKey, s.openaiVoice])
    : JSON.stringify(['browser', s.browserVoice]);
  return { key, useOpenAI };
}

function install(key: string, engine: SpeechEngine): SpeechEngine {
  dispose();
  current = { key, engine };
  return engine;
}

/** Cached per (engine, openaiKey, openaiVoice, browserVoice); recreated when they change. */
export function getEngine(): SpeechEngine {
  const { key, useOpenAI } = currentKey();
  if (current && current.key === key) return current.engine;
  const s = useSettingsStore.getState();
  const engine = testBuilder
    ? testBuilder()
    : useOpenAI
    ? createOpenAIEngine({ apiKey: s.openaiKey as string, voice: s.openaiVoice, audio: sharedAudio() })
    : createBrowserEngine({ voiceName: s.browserVoice });
  return install(key, engine);
}

export function __setEngineForTests(engine: SpeechEngine | null): void {
  if (engine === null) {
    dispose();
    return;
  }
  // Cached under the current settings key: changing engine settings still replaces it.
  install(currentKey().key, engine);
}

/** Tests: build replacement engines with this instead of the real ones. */
export function __setEngineBuilderForTests(builder: (() => SpeechEngine) | null): void {
  testBuilder = builder;
}

/** Key of the settings that select the engine; changes mean the cached engine is stale. */
export function engineSettingsKey(): string {
  return currentKey().key;
}
