import { create } from 'zustand';
import { KEYS, readJSON, removeKey, writeJSON } from '../../lib/storage/local';

export type Settings = {
  engine: 'browser' | 'openai';
  openaiVoice: string;
  browserVoice: string | null;
  rate: number;
  readCaptions: boolean;
  theme: 'system' | 'light' | 'dark';
  browserHintDismissed: boolean;
};

type State = Settings & {
  openaiKey: string | null;
  set(patch: Partial<Settings & { openaiKey: string | null }>): void;
  forgetKey(): void;
  hydrate(): void;
};

const defaults: Settings = {
  engine: 'browser',
  openaiVoice: 'coral',
  browserVoice: null,
  rate: 1,
  readCaptions: false,
  theme: 'system',
  browserHintDismissed: false,
};

const pickSettings = (s: Settings): Settings => ({
  engine: s.engine,
  openaiVoice: s.openaiVoice,
  browserVoice: s.browserVoice,
  rate: s.rate,
  readCaptions: s.readCaptions,
  theme: s.theme,
  browserHintDismissed: s.browserHintDismissed,
});

const loadSettings = (): Settings => ({ ...defaults, ...readJSON<Partial<Settings>>(KEYS.settings, {}) });
const loadKey = () => readJSON<string | null>(KEYS.openaiKey, null);

export const useSettingsStore = create<State>((set, get) => ({
  ...loadSettings(),
  openaiKey: loadKey(),
  set(patch) {
    const { openaiKey, ...rest } = patch;
    set({ ...rest, ...(openaiKey !== undefined ? { openaiKey } : {}) });
    writeJSON(KEYS.settings, pickSettings(get()));
    if (openaiKey !== undefined) {
      if (openaiKey === null) removeKey(KEYS.openaiKey);
      else writeJSON(KEYS.openaiKey, openaiKey);
    }
  },
  forgetKey() {
    removeKey(KEYS.openaiKey);
    set({ openaiKey: null, engine: 'browser' });
    writeJSON(KEYS.settings, pickSettings(get()));
  },
  hydrate: () => set({ ...loadSettings(), openaiKey: loadKey() }),
}));
