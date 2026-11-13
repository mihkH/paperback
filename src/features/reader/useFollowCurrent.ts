import { useCallback, useEffect, useRef, useState } from 'react';

const MANUAL_SCROLL_QUIET_MS = 4000;
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

function scrollToBlock(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
}

/**
 * Keeps the paragraph being read in view. A manual scroll (wheel, touch or a scroll key; the
 * scroll event itself is not used because programmatic scrolling fires it too) pauses following
 * for a few seconds, and `away` is then true so the page can offer a way back.
 */
export function useFollowCurrent(currentBlockId: string | null) {
  const lastManual = useRef(Number.NEGATIVE_INFINITY);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const mark = () => {
      lastManual.current = Date.now();
    };
    const onKey = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) mark();
    };
    window.addEventListener('wheel', mark, { passive: true });
    window.addEventListener('touchmove', mark, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('wheel', mark);
      window.removeEventListener('touchmove', mark);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    // Whether the user scrolled recently depends on the clock, so this decision can only be
    // made in response to the block changing, not derived during render.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (!currentBlockId) {
      setAway(false);
      return;
    }
    if (Date.now() - lastManual.current < MANUAL_SCROLL_QUIET_MS) {
      setAway(true);
    } else {
      setAway(false);
      scrollToBlock(currentBlockId);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [currentBlockId]);

  const backToCurrent = useCallback(() => {
    if (currentBlockId) scrollToBlock(currentBlockId);
    lastManual.current = Number.NEGATIVE_INFINITY;
    setAway(false);
  }, [currentBlockId]);

  return { away, backToCurrent };
}
