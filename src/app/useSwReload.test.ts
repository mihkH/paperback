import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useImportActivity } from '../features/import/importActivity';
import { usePlayerStore } from '../features/player/playerStore';
import { useSwReload } from './useSwReload';

class FakeContainer extends EventTarget {
  controller: object | null = {};
}

let sw: FakeContainer;

beforeEach(() => {
  sw = new FakeContainer();
  Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true });
  usePlayerStore.setState({ status: 'idle' });
  useImportActivity.setState({ running: 0 });
});

afterEach(() => {
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

const change = () => act(() => void sw.dispatchEvent(new Event('controllerchange')));

describe('useSwReload', () => {
  it('reloads on controllerchange when the player is idle and no import runs', () => {
    const reload = vi.fn();
    renderHook(() => useSwReload(reload));
    change();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('defers the reload while playing until the player is idle', () => {
    const reload = vi.fn();
    usePlayerStore.setState({ status: 'playing' });
    renderHook(() => useSwReload(reload));
    change();
    expect(reload).not.toHaveBeenCalled();
    act(() => usePlayerStore.setState({ status: 'paused' }));
    expect(reload).not.toHaveBeenCalled();
    act(() => usePlayerStore.setState({ status: 'idle' }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('defers the reload while an import runs', () => {
    const reload = vi.fn();
    useImportActivity.setState({ running: 1 });
    renderHook(() => useSwReload(reload));
    change();
    expect(reload).not.toHaveBeenCalled();
    act(() => useImportActivity.setState({ running: 0 }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload when the first service worker takes control of an uncontrolled page', () => {
    const reload = vi.fn();
    sw.controller = null;
    renderHook(() => useSwReload(reload));
    change();
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload on idle changes without a controllerchange', () => {
    const reload = vi.fn();
    usePlayerStore.setState({ status: 'playing' });
    renderHook(() => useSwReload(reload));
    act(() => usePlayerStore.setState({ status: 'idle' }));
    expect(reload).not.toHaveBeenCalled();
  });
});
