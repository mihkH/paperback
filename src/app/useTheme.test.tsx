import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSettingsStore } from '../features/settings/settingsStore';
import { useTheme } from './useTheme';

function Probe() {
  useTheme();
  return null;
}

const metas = () => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content);

beforeEach(() => {
  document.head.innerHTML =
    '<meta name="theme-color" content="#0b1612" media="(prefers-color-scheme: dark)" />' +
    '<meta name="theme-color" content="#eef3ef" media="(prefers-color-scheme: light)" />';
});
afterEach(() => {
  act(() => useSettingsStore.getState().set({ theme: 'system' }));
  document.head.innerHTML = '';
});

describe('useTheme', () => {
  it('paints the status bar light when Light is chosen, whatever the OS says', () => {
    act(() => useSettingsStore.getState().set({ theme: 'light' }));
    render(<Probe />);
    expect(metas()).toEqual(['#eef3ef', '#eef3ef']);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('paints the status bar dark when Dark is chosen', () => {
    act(() => useSettingsStore.getState().set({ theme: 'dark' }));
    render(<Probe />);
    expect(metas()).toEqual(['#0b1612', '#0b1612']);
  });

  it('hands the status bar back to the OS on System', () => {
    act(() => useSettingsStore.getState().set({ theme: 'dark' }));
    render(<Probe />);
    act(() => useSettingsStore.getState().set({ theme: 'system' }));
    expect(metas()).toEqual(['#0b1612', '#eef3ef']);
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
