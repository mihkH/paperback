import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from '../../app/useTheme';
import { __setEngineForTests } from '../player/engineFactory';
import { createEmitter, SpeechError, type SpeechEngine } from '../../lib/speech/SpeechEngine';
import { useAccessStore } from '../access/accessStore';
import { SettingsPage } from './SettingsPage';
import { useSettingsStore } from './settingsStore';

function fakeEngine() {
  const em = createEmitter();
  const engine: SpeechEngine = {
    kind: 'openai',
    play: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
    skipTo: vi.fn(),
    setRate: vi.fn(),
    on: em.on,
    dispose: vi.fn(),
  };
  return { engine, em };
}

beforeEach(() => {
  useSettingsStore.setState({ engine: 'browser', openaiKey: null, theme: 'system', rate: 1, readCaptions: false });
  useAccessStore.setState({ code: null });
});

afterEach(() => {
  __setEngineForTests(null);
  delete document.documentElement.dataset.theme;
});

describe('SettingsPage', () => {
  it('saves a trimmed key, enables the OpenAI option, and never shows the stored key', async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);
    expect(screen.getByRole('radio', { name: /OpenAI voice/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Enter a key first.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('OpenAI API key'), '  sk-abc  ');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(localStorage.getItem('pb:v1:openaiKey')).toBe(JSON.stringify('sk-abc'));
    expect(screen.getByText('Key saved.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /OpenAI voice/ })).toBeEnabled();
    const field = screen.getByLabelText('OpenAI API key') as HTMLInputElement;
    expect(field.value).toBe('');
    expect(field).toHaveAttribute('placeholder', 'Key saved (hidden)');
    expect(useSettingsStore.getState().engine).toBe('browser');
  });

  it('forgets the key after confirmation and switches to the browser engine', async () => {
    const user = userEvent.setup();
    useSettingsStore.getState().set({ openaiKey: 'sk-abc', engine: 'openai' });
    render(<SettingsPage />);
    await user.click(screen.getByRole('button', { name: 'Forget key' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(localStorage.getItem('pb:v1:openaiKey')).toBeNull();
    expect(useSettingsStore.getState().openaiKey).toBeNull();
    expect(useSettingsStore.getState().engine).toBe('browser');
  });

  it('shows the mapped message when the voice test fails', async () => {
    const user = userEvent.setup();
    const { engine, em } = fakeEngine();
    useSettingsStore.getState().set({ openaiKey: 'sk-abc' });
    __setEngineForTests(engine);
    vi.mocked(engine.play).mockImplementation(() => em.emit('error', new SpeechError('auth')));
    render(<SettingsPage />);
    await user.click(screen.getByRole('button', { name: 'Test voice' }));
    expect(engine.play).toHaveBeenCalledWith(
      [{ blockId: 'test', sectionId: 'test', text: 'This is Paperback. Your voice is working.' }],
      0,
    );
    expect(await screen.findByText('Your OpenAI key was rejected. Check it in Settings.')).toBeInTheDocument();
  });

  it('reports success when the voice test ends', async () => {
    const user = userEvent.setup();
    const { engine, em } = fakeEngine();
    __setEngineForTests(engine);
    vi.mocked(engine.play).mockImplementation(() => em.emit('end'));
    render(<SettingsPage />);
    await user.click(screen.getByRole('button', { name: 'Test voice' }));
    expect(await screen.findByText('Voice test finished.')).toBeInTheDocument();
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

  it('shows the speed with the player format and the cost estimate', () => {
    useSettingsStore.getState().set({ rate: 1.25 });
    render(<SettingsPage />);
    expect(screen.getByLabelText('Speed')).toHaveValue('1.25');
    expect(screen.getByText('1.25×')).toBeInTheDocument();
    expect(screen.getByText('About $0.60 for a 40,000-character paper')).toBeInTheDocument();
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
