import { createBrowserEngine } from '../../lib/speech/browserEngine';
import type { SpeechEngine } from '../../lib/speech/SpeechEngine';
import { useSettingsStore } from '../settings/settingsStore';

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

function currentKey(): string {
  return JSON.stringify(['browser', useSettingsStore.getState().browserVoice]);
}

function install(key: string, engine: SpeechEngine): SpeechEngine {
  dispose();
  current = { key, engine };
  return engine;
}

/** Cached per browser voice; recreated when it changes. */
export function getEngine(): SpeechEngine {
  const key = currentKey();
  if (current && current.key === key) return current.engine;
  const engine = testBuilder
    ? testBuilder()
    : createBrowserEngine({ voiceName: useSettingsStore.getState().browserVoice });
  return install(key, engine);
}

export function __setEngineForTests(engine: SpeechEngine | null): void {
  if (engine === null) {
    dispose();
    return;
  }
  // Cached under the current settings key: changing the voice still replaces it.
  install(currentKey(), engine);
}

/** Tests: build replacement engines with this instead of the real ones. */
export function __setEngineBuilderForTests(builder: (() => SpeechEngine) | null): void {
  testBuilder = builder;
}

/** Key of the settings that select the engine; changes mean the cached engine is stale. */
export function engineSettingsKey(): string {
  return currentKey();
}
