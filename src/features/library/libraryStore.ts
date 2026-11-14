import { create } from 'zustand';
import type { LibraryEntry } from '../../lib/parsing/model';
import { KEYS, readJSON, writeJSON } from '../../lib/storage/local';
import { clearAllPapers, deletePaper } from '../../lib/storage/papers';
import { useProgressStore } from '../reader/progressStore';

type State = {
  entries: LibraryEntry[];
  upsert(e: LibraryEntry): void;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
  touch(id: string): void;
  hydrate(): void;
};

const removalListeners = new Set<(id: string | null) => void>();

/**
 * Called synchronously when a paper is removed (`id`) or the library is cleared (`null`),
 * before its progress is cleared. The player uses it to stop playback of a deleted paper.
 */
export function onLibraryRemoval(fn: (id: string | null) => void): () => void {
  removalListeners.add(fn);
  return () => {
    removalListeners.delete(fn);
  };
}

const notifyRemoval = (id: string | null) => {
  for (const fn of [...removalListeners]) fn(id);
};

const sorted = (entries: LibraryEntry[]) =>
  [...entries].sort((a, b) => (a.lastOpenedAt < b.lastOpenedAt ? 1 : a.lastOpenedAt > b.lastOpenedAt ? -1 : 0));

export const useLibraryStore = create<State>((set, get) => {
  const commit = (entries: LibraryEntry[]) => {
    const next = sorted(entries);
    writeJSON(KEYS.library, next);
    set({ entries: next });
  };
  return {
    entries: sorted(readJSON<LibraryEntry[]>(KEYS.library, [])),
    upsert: (e) => commit([...get().entries.filter((x) => x.id !== e.id), e]),
    remove(id) {
      notifyRemoval(id);
      commit(get().entries.filter((x) => x.id !== id));
      useProgressStore.getState().clear(id);
      return deletePaper(id);
    },
    clear() {
      notifyRemoval(null);
      commit([]);
      useProgressStore.getState().clearAll();
      return clearAllPapers();
    },
    touch(id) {
      const now = new Date().toISOString();
      commit(get().entries.map((x) => (x.id === id ? { ...x, lastOpenedAt: now } : x)));
    },
    hydrate: () => set({ entries: sorted(readJSON<LibraryEntry[]>(KEYS.library, [])) }),
  };
});
