import { create } from 'zustand';
import { KEYS, readJSON, writeJSON } from '../../lib/storage/local';

type Progress = { blockId: string; updatedAt: string };
type State = {
  byPaper: Record<string, Progress>;
  set(paperId: string, blockId: string): void;
  get(paperId: string): Progress | undefined;
  clear(paperId: string): void;
  clearAll(): void;
  hydrate(): void;
};

const load = () => readJSON<Record<string, Progress>>(KEYS.progress, {});

export const useProgressStore = create<State>((set, get) => ({
  byPaper: load(),
  set(paperId, blockId) {
    const byPaper = { ...get().byPaper, [paperId]: { blockId, updatedAt: new Date().toISOString() } };
    writeJSON(KEYS.progress, byPaper);
    set({ byPaper });
  },
  get: (paperId) => get().byPaper[paperId],
  clear(paperId) {
    const byPaper = { ...get().byPaper };
    delete byPaper[paperId];
    writeJSON(KEYS.progress, byPaper);
    set({ byPaper });
  },
  clearAll() {
    writeJSON(KEYS.progress, {});
    set({ byPaper: {} });
  },
  hydrate: () => set({ byPaper: load() }),
}));
