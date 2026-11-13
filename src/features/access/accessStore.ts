import { create } from 'zustand';
import { KEYS, readJSON, removeKey, writeJSON } from '../../lib/storage/local';

type State = {
  code: string | null;
  setCode(c: string): void;
  clear(): void;
};

export const useAccessStore = create<State>((set) => ({
  code: readJSON<string | null>(KEYS.accessCode, null),
  setCode(c) {
    const code = c.trim();
    set({ code });
    writeJSON(KEYS.accessCode, code);
  },
  clear() {
    removeKey(KEYS.accessCode);
    set({ code: null });
  },
}));
