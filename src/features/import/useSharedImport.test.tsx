import { renderHook, waitFor } from '@testing-library/react';
import { createStore, get, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSharedImport } from './useSharedImport';

const store = createStore('paperback', 'kv');

describe('useSharedImport', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('imports a shared url and clears the query', async () => {
    window.history.replaceState(null, '', '/?shared=url&u=https%3A%2F%2Farxiv.org%2Fabs%2F1234');
    const run = vi.fn().mockResolvedValue(null);
    renderHook(() => useSharedImport(run));
    await waitFor(() => expect(run).toHaveBeenCalledWith({ url: 'https://arxiv.org/abs/1234' }));
    expect(window.location.search).toBe('');
  });

  it('imports a shared file from storage and deletes it once the import returns a paper', async () => {
    await set('pending-share', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), store);
    window.history.replaceState(null, '', '/?shared=file');
    let resolve: (v: unknown) => void = () => {};
    const run = vi.fn(() => new Promise((r) => (resolve = r)));
    renderHook(() => useSharedImport(run));
    await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    const arg = (run.mock.calls[0] as unknown[])[0] as { file: File };
    expect(arg.file).toBeInstanceOf(Blob);
    expect(arg.file.type).toBe('application/pdf');
    expect(window.location.search).toBe('');
    // Still there while the import runs.
    expect(await get('pending-share', store)).toBeDefined();
    resolve({ id: 'p1' });
    await waitFor(async () => expect(await get('pending-share', store)).toBeUndefined());
  });

  it('keeps the shared file when the import fails or returns no paper', async () => {
    for (const run of [vi.fn().mockResolvedValue(null), vi.fn().mockRejectedValue(new Error('boom'))]) {
      await set('pending-share', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), store);
      window.history.replaceState(null, '', '/?shared=file');
      const { unmount } = renderHook(() => useSharedImport(run));
      await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
      await new Promise((r) => setTimeout(r, 20));
      expect(await get('pending-share', store)).toBeDefined();
      unmount();
    }
  });

  it('does nothing without a shared param', async () => {
    const run = vi.fn();
    renderHook(() => useSharedImport(run));
    await new Promise((r) => setTimeout(r, 20));
    expect(run).not.toHaveBeenCalled();
  });
});
