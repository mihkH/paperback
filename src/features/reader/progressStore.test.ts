import { beforeEach, describe, expect, it } from 'vitest';
import { useProgressStore } from './progressStore';

beforeEach(() => useProgressStore.getState().clearAll());

describe('progressStore', () => {
  it('persists set and clears', () => {
    useProgressStore.getState().set('p1', 's2-b3');
    const raw = JSON.parse(localStorage.getItem('pb:v1:progress')!);
    expect(raw.p1.blockId).toBe('s2-b3');
    useProgressStore.getState().hydrate();
    expect(useProgressStore.getState().get('p1')?.blockId).toBe('s2-b3');
    useProgressStore.getState().clear('p1');
    expect(JSON.parse(localStorage.getItem('pb:v1:progress')!).p1).toBeUndefined();
    expect(useProgressStore.getState().get('p1')).toBeUndefined();
  });
});
