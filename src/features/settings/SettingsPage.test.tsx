import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTheme } from '../../app/useTheme';
import { __setEngineForTests } from '../player/engineFactory';
import { usePlayerStore } from '../player/playerStore';
import { createOpenAIEngine } from '../../lib/speech/openaiEngine';
import { createEmitter, SpeechError, type SpeechEngine } from '../../lib/speech/SpeechEngine';

vi.mock('../../lib/speech/openaiEngine', () => ({ createOpenAIEngine: vi.fn() }));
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
  usePlayerStore.setState({ status: 'idle', paperId: null, items: [], error: null });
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

  describe('Test voice', () => {
    const TEST_ITEM = { blockId: 'test', sectionId: 'test', text: 'This is Paperback. Your voice is working.' };
    let player: ReturnType<typeof fakeEngine>;
    let tester: ReturnType<typeof fakeEngine>;

    beforeEach(() => {
      player = fakeEngine();
      __setEngineForTests(player.engine);
      tester = fakeEngine();
      vi.mocked(createOpenAIEngine).mockReset().mockReturnValue(tester.engine);
    });

    const expectPlayerUntouched = () => {
      expect(player.engine.play).not.toHaveBeenCalled();
      expect(player.engine.stop).not.toHaveBeenCalled();
      expect(usePlayerStore.getState().status).toBe('idle');
    };

    it('tests OpenAI with the entered key even while the browser voice is selected', async () => {
      const user = userEvent.setup();
      useSettingsStore.setState({ engine: 'browser', openaiKey: 'sk-saved', openaiVoice: 'nova' });
      vi.mocked(tester.engine.play).mockImplementation(() => tester.em.emit('error', new SpeechError('auth')));
      render(<SettingsPage />);
      await user.type(screen.getByLabelText('OpenAI API key'), ' sk-typed ');
      await user.click(screen.getByRole('button', { name: 'Test voice' }));
      expect(createOpenAIEngine).toHaveBeenCalledTimes(1);
      const opts = vi.mocked(createOpenAIEngine).mock.calls[0][0];
      expect(opts).toMatchObject({ apiKey: 'sk-typed', voice: 'nova' });
      expect(opts.audio).toBeInstanceOf(HTMLAudioElement);
      expect(tester.engine.play).toHaveBeenCalledWith([TEST_ITEM], 0);
      expect(await screen.findByText('Your OpenAI key was rejected. Check it in Settings.')).toBeInTheDocument();
      expect(tester.engine.dispose).toHaveBeenCalled();
      expectPlayerUntouched();
    });

    it('uses the saved key when nothing is entered, reports success and disposes', async () => {
      const user = userEvent.setup();
      useSettingsStore.setState({ engine: 'openai', openaiKey: 'sk-saved' });
      vi.mocked(tester.engine.play).mockImplementation(() => {
        tester.em.emit('statechange', 'playing');
        tester.em.emit('end');
      });
      render(<SettingsPage />);
      await user.click(screen.getByRole('button', { name: 'Test voice' }));
      expect(vi.mocked(createOpenAIEngine).mock.calls[0][0].apiKey).toBe('sk-saved');
      expect(await screen.findByText('Voice test finished.')).toBeInTheDocument();
      expect(tester.engine.dispose).toHaveBeenCalled();
      expectPlayerUntouched();
    });

    it('asks for a key when none is entered or saved', async () => {
      const user = userEvent.setup();
      render(<SettingsPage />);
      await user.click(screen.getByRole('button', { name: 'Test voice' }));
      expect(screen.getByText('Enter a key first.')).toBeInTheDocument();
      expect(createOpenAIEngine).not.toHaveBeenCalled();
    });

    it('disposes the test engine on unmount', async () => {
      const user = userEvent.setup();
      useSettingsStore.setState({ openaiKey: 'sk-saved' });
      const { unmount } = render(<SettingsPage />);
      await user.click(screen.getByRole('button', { name: 'Test voice' }));
      expect(tester.engine.dispose).not.toHaveBeenCalled();
      unmount();
      expect(tester.engine.dispose).toHaveBeenCalled();
    });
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
