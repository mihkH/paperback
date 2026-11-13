import { useCallback, useEffect, useRef } from 'react';

export const SWIPE_CLOSE_PX = 120;

/** Swipe-down closes only at scale 1, for a mostly vertical drag longer than the threshold. */
export function shouldCloseOnSwipe(startY: number, endY: number, scale: number, dx = 0): boolean {
  const dy = endY - startY;
  return scale <= 1 && dy > SWIPE_CLOSE_PX && dy > Math.abs(dx);
}

/** Tracks the zoom scale of the current item; a different item always reads as scale 1. */
export function useItemScale(itemId: string) {
  const record = useRef<{ id: string; value: number }>({ id: itemId, value: 1 });
  // A remounted wrapper starts at scale 1 and fires no onTransformed, so reset on every id change.
  useEffect(() => {
    record.current = { id: itemId, value: 1 };
  }, [itemId]);
  const get = useCallback(() => (record.current.id === itemId ? record.current.value : 1), [itemId]);
  const set = useCallback(
    (value: number) => {
      record.current = { id: itemId, value };
    },
    [itemId],
  );
  return { get, set };
}
