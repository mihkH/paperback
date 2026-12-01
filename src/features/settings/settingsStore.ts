import { create } from 'zustand';
import { KEYS, readJSON, writeJSON } from '../../lib/storage/local';

export type Settings = {
  browserVoice: string | null;
  rate: number;
  readCaptions: boolean;
  theme: 'system' | 'light' | 'dark';
  browserHintDismissed: boolean;
};

type State = Settings & {
  set(patch: Partial<Settings>): void;
  hydrate(): void;
};

const defaults: Settings = {
  browserVoice: null,
  rate: 1,
  readCaptions: false,
  theme: 'system',
  browserHintDismissed: false,
};

const pickSettings = (s: Settings): Settings => ({
  browserVoice: s.browserVoice,
  rate: s.rate,
  readCaptions: s.readCaptions,
  theme: s.theme,
  browserHintDismissed: s.browserHintDismissed,
});

const loadSettings = (): Settings => pickSettings({ ...defaults, ...readJSON<Partial<Settings>>(KEYS.settings, {}) });

export const useSettingsStore = create<State>((set, get) => ({
  ...loadSettings(),
  set(patch) {
    set(patch);
    writeJSON(KEYS.settings, pickSettings(get()));
  },
  hydrate: () => set(loadSettings()),
}));
