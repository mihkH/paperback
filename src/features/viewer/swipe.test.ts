import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { shouldCloseOnSwipe, useItemScale } from './swipe';

describe('shouldCloseOnSwipe', () => {
  it('closes on a long downward swipe at scale 1', () => {
    expect(shouldCloseOnSwipe(100, 300, 1)).toBe(true);
  });
  it('ignores short, upward, zoomed or sideways swipes', () => {
    expect(shouldCloseOnSwipe(100, 200, 1)).toBe(false);
    expect(shouldCloseOnSwipe(300, 100, 1)).toBe(false);
    expect(shouldCloseOnSwipe(100, 300, 3)).toBe(false);
    expect(shouldCloseOnSwipe(100, 300, 1, 400)).toBe(false);
  });
});

describe('useItemScale', () => {
  it('reads as 1 again after the item changes', () => {
    const { result, rerender } = renderHook(({ id }) => useItemScale(id), { initialProps: { id: 'f1' } });
    result.current.set(3);
    expect(result.current.get()).toBe(3);
    rerender({ id: 'f2' });
    expect(result.current.get()).toBe(1);
  });

  it('reads 1 when returning to an item that was zoomed before leaving it', () => {
    const { result, rerender } = renderHook(({ id }) => useItemScale(id), { initialProps: { id: 'f1' } });
    result.current.set(3);
    rerender({ id: 'f2' });
    rerender({ id: 'f1' });
    expect(result.current.get()).toBe(1);
  });
});
