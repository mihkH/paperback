import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useTheme } from '../../app/useTheme';
import { __setEngineForTests } from '../player/engineFactory';
import { usePlayerStore } from '../player/playerStore';
import { useAccessStore } from '../access/accessStore';
import { SettingsPage } from './SettingsPage';
import { useSettingsStore } from './settingsStore';

beforeEach(() => {
  useSettingsStore.setState({ theme: 'system', rate: 1, readCaptions: false });
  useAccessStore.setState({ code: null });
  usePlayerStore.setState({ status: 'idle', paperId: null, items: [], error: null });
});

afterEach(() => {
  __setEngineForTests(null);
  delete document.documentElement.dataset.theme;
});

describe('SettingsPage', () => {
  it('offers only the built-in browser voices', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    expect(screen.queryByText(/OpenAI/)).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Browser voice'), 'System default');
    expect(useSettingsStore.getState().browserVoice).toBeNull();
  });

  it('applies the dark theme to the document', async () => {
    const user = userEvent.setup();
    renderHook(() => useTheme());
    render(<SettingsPage />);
    await user.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    act(() => useSettingsStore.getState().set({ theme: 'system' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('shows the speed with the player format', () => {
    useSettingsStore.getState().set({ rate: 1.25 });
    render(<SettingsPage />);
    expect(screen.getByLabelText('Speed')).toHaveValue('1.25');
    expect(screen.getByText('1.25×')).toBeInTheDocument();
  });

  it('manages the access code', async () => {
    const user = userEvent.setup();
    useAccessStore.setState({ code: 'abc' });
    render(<SettingsPage />);
    expect(screen.getByText('Access code saved')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    await user.type(screen.getByRole('textbox', { name: 'Access code' }), ' new1 ');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(useAccessStore.getState().code).toBe('new1');
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(useAccessStore.getState().code).toBeNull();
  });
});
