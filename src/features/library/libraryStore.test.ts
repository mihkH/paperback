import { beforeEach, describe, expect, it } from 'vitest';
import { useLibraryStore } from './libraryStore';
import { useProgressStore } from '../reader/progressStore';
import { getPaper, savePaper } from '../../lib/storage/papers';
import { KEYS, readJSON } from '../../lib/storage/local';
import type { LibraryEntry, Paper } from '../../lib/parsing/model';

const entry = (id: string, lastOpenedAt = '2026-01-01T00:00:00.000Z'): LibraryEntry => ({
  id, title: 'T' + id, origin: 'url', sourceType: 'html', completeness: 'full',
  importedAt: '2026-01-01T00:00:00.000Z', lastOpenedAt, progressPct: 0,
});
const paper = (id: string): Paper => ({
  id, origin: 'url', sourceType: 'html', title: 'T', authors: [], completeness: 'full', sections: [],
  importedAt: '2026-01-01T00:00:00.000Z', lastOpenedAt: '2026-01-01T00:00:00.000Z',
});

beforeEach(async () => {
  await useLibraryStore.getState().clear();
  useProgressStore.getState().clearAll();
});

describe('libraryStore', () => {
  it('upsert keeps one entry per id and sorts by lastOpenedAt desc', () => {
    const s = useLibraryStore.getState();
    s.upsert(entry('a', '2026-01-01T00:00:00.000Z'));
    s.upsert(entry('a', '2026-01-01T00:00:00.000Z'));
    s.upsert(entry('b', '2026-02-01T00:00:00.000Z'));
    expect(useLibraryStore.getState().entries.map((e) => e.id)).toEqual(['b', 'a']);
  });
  it('remove deletes entry, paper and progress', async () => {
    await savePaper(paper('a'));
    useLibraryStore.getState().upsert(entry('a'));
    useProgressStore.getState().set('a', 's0-b0');
    await useLibraryStore.getState().remove('a');
    expect(useLibraryStore.getState().entries).toHaveLength(0);
    expect(await getPaper('a')).toBeUndefined();
    expect(useProgressStore.getState().get('a')).toBeUndefined();
  });
  it('persists and hydrates from localStorage', () => {
    useLibraryStore.getState().upsert(entry('a'));
    expect(readJSON<LibraryEntry[]>(KEYS.library, [])).toHaveLength(1);
    useLibraryStore.setState({ entries: [] });
    useLibraryStore.getState().hydrate();
    expect(useLibraryStore.getState().entries.map((e) => e.id)).toEqual(['a']);
  });
  it('touch updates lastOpenedAt and re-sorts', () => {
    const s = useLibraryStore.getState();
    s.upsert(entry('a', '2026-03-01T00:00:00.000Z'));
    s.upsert(entry('b', '2026-02-01T00:00:00.000Z'));
    s.touch('b');
    expect(useLibraryStore.getState().entries[0].id).toBe('b');
  });
});
