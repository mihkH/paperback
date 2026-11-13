import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Paper } from '../parsing/model';

const fail = vi.hoisted(() => ({ on: false }));
vi.mock('idb-keyval', async () => {
  const actual = await vi.importActual<typeof import('idb-keyval')>('idb-keyval');
  return {
    ...actual,
    set: (key: IDBValidKey, value: unknown, store?: unknown) => {
      if (fail.on && String(key).startsWith('paper:')) {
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
  await clearAllPapers();
});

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
});
