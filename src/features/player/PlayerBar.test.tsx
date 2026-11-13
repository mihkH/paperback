import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Paper } from '../../lib/parsing/model';
import { useSettingsStore } from '../settings/settingsStore';
import { PlayerBar } from './PlayerBar';
import { usePlayerStore } from './playerStore';
import { nextRate } from './SpeedControl';

const para = (id: string, text: string) => ({ kind: 'paragraph' as const, id, text });

const paper: Paper = {
  id: 'p1',
  origin: 'url',
  sourceType: 'html',
  title: 'A Paper',
  authors: ['Ann'],
  completeness: 'full',
  importedAt: '2026-01-01T00:00:00.000Z',
  lastOpenedAt: '2026-01-01T00:00:00.000Z',
  sections: [
    {
      id: 's1',
      heading: 'Introduction',
      level: 1,
      blocks: [para('s1-b0', 'One.'), para('s1-b1', 'Two.'), para('s1-b2', 'Three.')],
    },
  ],
};

const actions = () => ({
  toggle: vi.fn(),
  next: vi.fn(),
  previous: vi.fn(),
  switchToBrowserVoice: vi.fn(),
  setRate: vi.fn((r: number) => useSettingsStore.getState().set({ rate: r })),
});

beforeEach(() => {
  useSettingsStore.setState({ engine: 'browser', rate: 1, browserHintDismissed: false });
  usePlayerStore.setState({
    paperId: 'p1',
    items: [],
    index: 0,
    status: 'idle',
    currentBlockId: null,
    error: null,
    ...actions(),
  });
});

describe('PlayerBar', () => {
  it('shows Pause while playing and toggles on click', async () => {
    usePlayerStore.setState({ status: 'playing' });
    render(<PlayerBar paper={paper} />);
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(usePlayerStore.getState().toggle).toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Player' })).toBeInTheDocument();
  });

  it('shows Play when paused or idle, and Ready when nothing is queued', () => {
    render(<PlayerBar paper={paper} />);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });

  it('previous and next call the store', async () => {
    render(<PlayerBar paper={paper} />);
    await userEvent.click(screen.getByRole('button', { name: 'Previous paragraph' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next paragraph' }));
    expect(usePlayerStore.getState().previous).toHaveBeenCalled();
    expect(usePlayerStore.getState().next).toHaveBeenCalled();
  });

  it('speed button shows 1× and cycles to 1.25×', async () => {
    render(<PlayerBar paper={paper} />);
    const btn = screen.getByRole('button', { name: /speed/i });
    expect(btn).toHaveTextContent('1×');
    await userEvent.click(btn);
    expect(usePlayerStore.getState().setRate).toHaveBeenCalledWith(1.25);
    expect(screen.getByRole('button', { name: /speed/i })).toHaveTextContent('1.25×');
  });

  it('cycles 0.75 → 1 → 1.25 → 1.5 → 1.75 → 2 → 0.75', () => {
    expect([0.75, 1, 1.25, 1.5, 1.75, 2].map(nextRate)).toEqual([1, 1.25, 1.5, 1.75, 2, 0.75]);
  });

  it('shows the error message and recovers with browser voice on quota', async () => {
    usePlayerStore.setState({
      status: 'paused',
      error: { code: 'quota', message: 'Your OpenAI account is out of credit or hit its limit.' },
    });
    render(<PlayerBar paper={paper} />);
    expect(screen.getByText('Your OpenAI account is out of credit or hit its limit.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use browser voice' }));
    expect(usePlayerStore.getState().switchToBrowserVoice).toHaveBeenCalled();
  });

  it('offers no browser voice button for network errors', () => {
    usePlayerStore.setState({ error: { code: 'network', message: 'Net down' } });
    render(<PlayerBar paper={paper} />);
    expect(screen.getByText('Net down')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use browser voice' })).not.toBeInTheDocument();
  });

  it('shows "Introduction · ¶ 2 of 3" for the second paragraph', () => {
    usePlayerStore.setState({
      status: 'playing',
      currentBlockId: 's1-b1',
      items: [{ blockId: 's1-b1', sectionId: 's1', text: 'Two.' }],
    });
    render(<PlayerBar paper={paper} />);
    expect(screen.getByText('Introduction · ¶ 2 of 3')).toBeInTheDocument();
  });

  it('announces Playing / Paused politely', () => {
    usePlayerStore.setState({ status: 'paused' });
    render(<PlayerBar paper={paper} />);
    const live = screen.getByText('Paused');
    expect(live).toHaveAttribute('aria-live', 'polite');
  });

  it('shows the browser hint only when browser engine is playing, and dismiss persists', async () => {
    const hint = /Keep the screen on\./;
    usePlayerStore.setState({ status: 'paused' });
    const { rerender } = render(<PlayerBar paper={paper} />);
    expect(screen.queryByText(hint)).not.toBeInTheDocument();

    usePlayerStore.setState({ status: 'playing' });
    rerender(<PlayerBar paper={paper} />);
    expect(screen.getByText(hint)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(useSettingsStore.getState().browserHintDismissed).toBe(true);
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
  });

  it('hides the hint for the openai engine', () => {
    useSettingsStore.setState({ engine: 'openai' });
    usePlayerStore.setState({ status: 'playing' });
    render(<PlayerBar paper={paper} />);
    expect(screen.queryByText(/Keep the screen on\./)).not.toBeInTheDocument();
  });
});
