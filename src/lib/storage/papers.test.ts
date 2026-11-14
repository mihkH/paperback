import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Paper } from '../parsing/model';

const fail = vi.hoisted(() => ({ on: false, key: null as string | null }));
vi.mock('idb-keyval', async () => {
  const actual = await vi.importActual<typeof import('idb-keyval')>('idb-keyval');
  return {
    ...actual,
    set: (key: IDBValidKey, value: unknown, store?: unknown) => {
      if ((fail.on && String(key).startsWith('paper:')) || fail.key === String(key)) {
        return Promise.reject(new DOMException('', 'QuotaExceededError'));
      }
      return actual.set(key, value, store as never);
    },
  };
});

import { clearAllPapers, deletePaper, getImage, getPaper, savePaper, StorageFullError } from './papers';

const paper = (id: string): Paper => ({
  id,
  origin: 'url',
  url: 'https://x.org/' + id,
  sourceType: 'html',
  title: 'T',
  authors: ['A'],
  completeness: 'full',
  sections: [{ id: 's0', heading: 'H', level: 1, blocks: [{ kind: 'paragraph', id: 's0-b0', text: 'hi' }] }],
  importedAt: '2026-01-01T00:00:00.000Z',
  lastOpenedAt: '2026-01-01T00:00:00.000Z',
});

beforeEach(async () => {
  fail.on = false;
  fail.key = null;
  await clearAllPapers();
});

// Plain strings stand in for image blobs so their contents can be compared after a round trip.
const img = (key: string, body: string) => ({ key, blob: body as unknown as Blob });

describe('papers storage', () => {
  it('saves and gets a paper', async () => {
    await savePaper(paper('p1'));
    expect(await getPaper('p1')).toEqual(paper('p1'));
  });
  it('deletePaper removes paper and images', async () => {
    await savePaper(paper('p1'), [{ key: 'img:p1:s0-b1', blob: new Blob(['x']) }]);
    expect(await getImage('img:p1:s0-b1')).toBeDefined();
    await deletePaper('p1');
    expect(await getPaper('p1')).toBeUndefined();
    expect(await getImage('img:p1:s0-b1')).toBeUndefined();
  });
  it('rolls back and throws StorageFullError on quota error', async () => {
    fail.on = true;
    await expect(
      savePaper(paper('p1'), [{ key: 'img:p1:s0-b1', blob: new Blob(['x']) }]),
    ).rejects.toBeInstanceOf(StorageFullError);
    expect(await getImage('img:p1:s0-b1')).toBeUndefined();
    expect(await getPaper('p1')).toBeUndefined();
  });
  it('a failed re-import keeps the existing paper and its images', async () => {
    const old = { ...paper('p1'), title: 'Old' };
    await savePaper(old, [img('img:p1:a', 'old-a'), img('img:p1:b', 'old-b')]);
    fail.key = 'img:p1:c';
    await expect(
      savePaper({ ...paper('p1'), title: 'New' }, [img('img:p1:a', 'new-a'), img('img:p1:c', 'new-c')]),
    ).rejects.toBeInstanceOf(StorageFullError);
    expect(await getPaper('p1')).toEqual(old);
    expect(await getImage('img:p1:a')).toBe('old-a');
    expect(await getImage('img:p1:b')).toBe('old-b');
    expect(await getImage('img:p1:c')).toBeUndefined();
  });
  it('a failed paper write on re-import keeps the existing paper', async () => {
    const old = { ...paper('p1'), title: 'Old' };
    await savePaper(old, [img('img:p1:a', 'old-a')]);
    fail.on = true;
    await expect(savePaper({ ...paper('p1'), title: 'New' }, [img('img:p1:a', 'new-a')])).rejects.toBeInstanceOf(
      StorageFullError,
    );
    expect(await getPaper('p1')).toEqual(old);
    expect(await getImage('img:p1:a')).toBe('old-a');
  });
  it('a successful re-import deletes images the new paper no longer uses', async () => {
    await savePaper(paper('p1'), [img('img:p1:a', 'old-a'), img('img:p1:b', 'old-b')]);
    await savePaper({ ...paper('p1'), title: 'New' }, [img('img:p1:a', 'new-a')]);
    expect(await getImage('img:p1:a')).toBe('new-a');
    expect(await getImage('img:p1:b')).toBeUndefined();
    expect((await getPaper('p1'))?.title).toBe('New');
  });
});
