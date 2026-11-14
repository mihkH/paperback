import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryEntry, Paper } from '../../lib/parsing/model';
import { buildQueue } from '../../lib/parsing/speechText';
import {
  createEmitter,
  SpeechError,
  type SpeechEngine,
  type SpeechEngineEvents,
} from '../../lib/speech/SpeechEngine';
import { useLibraryStore } from '../library/libraryStore';
import { useProgressStore } from '../reader/progressStore';
import { useSettingsStore } from '../settings/settingsStore';
import { __setEngineBuilderForTests, __setEngineForTests } from './engineFactory';
import { usePlayerStore } from './playerStore';

function fakeEngine(kind: 'browser' | 'openai' = 'browser') {
  const em = createEmitter();
  const engine = {
    kind,
    on: em.on,
    play: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
    skipTo: vi.fn(),
    setRate: vi.fn(),
    dispose: vi.fn(),
  };
  const emit = <K extends keyof SpeechEngineEvents>(k: K, ...a: Parameters<SpeechEngineEvents[K]>) =>
    em.emit(k, ...a);
  return { engine: engine as unknown as SpeechEngine, raw: engine, emit };
}

const para = (id: string, text: string) => ({ kind: 'paragraph' as const, id, text });

const paper: Paper = {
  id: 'p1',
  origin: 'url',
  sourceType: 'html',
  title: 'A Paper',
  authors: ['Ann', 'Bo'],
  completeness: 'full',
  importedAt: '2026-01-01T00:00:00.000Z',
  lastOpenedAt: '2026-01-01T00:00:00.000Z',
  sections: [
    {
      id: 's1',
      heading: 'Intro',
      level: 1,
      blocks: [
        para('s1-b0', 'First paragraph here.'),
        para('s1-b1', 'Second paragraph here.'),
        { kind: 'figure', id: 's1-fig', label: 'Figure 1', caption: 'A caption.', image: { type: 'remote', url: 'x' } },
        para('s1-b2', 'Third paragraph here.'),
        para('s1-b3', 'Fourth paragraph here.'),
      ],
    },
  ],
};

const entry: LibraryEntry = {
  id: 'p1',
  title: 'A Paper',
  origin: 'url',
  sourceType: 'html',
  completeness: 'full',
  importedAt: paper.importedAt,
  lastOpenedAt: paper.lastOpenedAt,
  progressPct: 0,
};

let fake: ReturnType<typeof fakeEngine>;

beforeEach(() => {
  vi.useFakeTimers();
  useSettingsStore.setState({ engine: 'browser', openaiKey: null, rate: 1, readCaptions: false });
  useProgressStore.setState({ byPaper: {} });
  useLibraryStore.setState({ entries: [entry] });
  usePlayerStore.setState({
    paperId: null, mode: 'all', items: [], index: 0, status: 'idle', currentBlockId: null, error: null,
  });
  fake = fakeEngine();
  __setEngineForTests(fake.engine);
});

afterEach(() => {
  __setEngineForTests(null);
  __setEngineBuilderForTests(null);
  vi.useRealTimers();
});

describe('playerStore', () => {
  it('playAll plays the queue from 0, and itemstart updates the current block and progress', () => {
    usePlayerStore.getState().playAll(paper);
    const items = buildQueue(paper, { readCaptions: false });
    expect(fake.raw.play).toHaveBeenCalledWith(items, 0);

    fake.emit('itemstart', 1);
    const s = usePlayerStore.getState();
    expect(s.index).toBe(1);
    expect(s.currentBlockId).toBe(items[1].blockId);
    expect(useProgressStore.getState().get('p1')?.blockId).toBe('s1-b1');
    expect(useLibraryStore.getState().entries[0].progressPct).toBe(50);
  });

  it('playAll(paper, blockId) starts at the matching index', () => {
    usePlayerStore.getState().playAll(paper, 's1-b2');
    expect(fake.raw.play).toHaveBeenCalledWith(expect.any(Array), 2);
  });

  it('a block not in the queue (a figure) starts at the next paragraph after it', () => {
    usePlayerStore.getState().playAll(paper, 's1-fig');
    expect(fake.raw.play).toHaveBeenCalledWith(expect.any(Array), 2);
  });

  it('starts at 0 when nothing comes at or after the block', () => {
    const trailing: Paper = {
      ...paper,
      sections: [{ ...paper.sections[0], blocks: [...paper.sections[0].blocks, { ...(paper.sections[0].blocks[2] as object), id: 'end-fig' } as never] }],
    };
    usePlayerStore.getState().playAll(trailing, 'end-fig');
    expect(fake.raw.play).toHaveBeenCalledWith(expect.any(Array), 0);
  });

  it('applies the settings rate before play, and setRate persists it', () => {
    useSettingsStore.setState({ rate: 1.5 });
    usePlayerStore.getState().playAll(paper);
    expect(fake.raw.setRate).toHaveBeenCalledWith(1.5);
    expect(fake.raw.setRate.mock.invocationCallOrder[0]).toBeLessThan(fake.raw.play.mock.invocationCallOrder[0]);
    usePlayerStore.getState().setRate(2);
    expect(useSettingsStore.getState().rate).toBe(2);
    expect(fake.raw.setRate).toHaveBeenLastCalledWith(2);
  });

  it('playBlock is single mode with one item and leaves progress alone', () => {
    usePlayerStore.getState().playBlock(paper, 's1-b2');
    const s = usePlayerStore.getState();
    expect(s.mode).toBe('single');
    expect(s.items).toHaveLength(1);
    fake.emit('itemstart', 0);
    expect(useProgressStore.getState().get('p1')).toBeUndefined();
    expect(useLibraryStore.getState().entries[0].progressPct).toBe(0);
  });

  it('keeps the previous percentage on a figure caption and skips papers not in the library', () => {
    useSettingsStore.setState({ readCaptions: true });
    usePlayerStore.getState().playAll(paper);
    fake.emit('itemstart', 1);
    expect(useLibraryStore.getState().entries[0].progressPct).toBe(50);
    fake.emit('itemstart', 2); // figure
    expect(useProgressStore.getState().get('p1')?.blockId).toBe('s1-fig');
    expect(useLibraryStore.getState().entries[0].progressPct).toBe(50);

    useLibraryStore.setState({ entries: [] });
    fake.emit('itemstart', 3);
    expect(useLibraryStore.getState().entries).toEqual([]);
  });

  it('maps statechange to status', () => {
    usePlayerStore.getState().playAll(paper);
    fake.emit('statechange', 'loading');
    expect(usePlayerStore.getState().status).toBe('loading');
    fake.emit('statechange', 'playing');
    expect(usePlayerStore.getState().status).toBe('playing');
  });

  it('keeps navigator.mediaSession accurate: paused stays paused across itemstart, section shown', () => {
    const fakeSession = { playbackState: 'none', metadata: null as unknown, setActionHandler: vi.fn() };
    vi.stubGlobal('MediaMetadata', class { constructor(public init: unknown) { Object.assign(this, init as object); } });
    Object.defineProperty(navigator, 'mediaSession', { value: fakeSession, configurable: true });
    try {
      usePlayerStore.getState().playAll(paper);
      fake.emit('itemstart', 0);
      fake.emit('statechange', 'playing');
      expect(fakeSession.playbackState).toBe('playing');
      fake.emit('statechange', 'paused');
      expect(fakeSession.playbackState).toBe('paused');
      fake.emit('itemstart', 1);
      expect(fakeSession.playbackState).toBe('paused');
      expect((fakeSession.metadata as { album: string }).album).toBe('Intro');
    } finally {
      delete (navigator as unknown as Record<string, unknown>).mediaSession;
      vi.unstubAllGlobals();
    }
  });

  it('an auth error pauses, keeps the index and shows the plain message', () => {
    usePlayerStore.getState().playAll(paper);
    fake.emit('itemstart', 2);
    fake.emit('error', new SpeechError('auth'));
    const s = usePlayerStore.getState();
    expect(s.status).toBe('paused');
    expect(s.index).toBe(2);
    expect(s.error).toEqual({ code: 'auth', message: 'Your OpenAI key was rejected. Check it in Settings.' });
  });

  it('switchToBrowserVoice clears the error, sets the browser engine and resumes at the index', () => {
    useSettingsStore.setState({ engine: 'openai', openaiKey: 'sk-x' });
    const openai = fakeEngine('openai');
    __setEngineForTests(openai.engine);
    usePlayerStore.getState().playAll(paper);
    openai.emit('itemstart', 2);
    openai.emit('error', new SpeechError('auth'));
    const items = usePlayerStore.getState().items;

    const next = fakeEngine();
    // The store asks the factory for the engine right after the setting changes.
    const unsub = useSettingsStore.subscribe(() => {
      unsub();
      __setEngineForTests(next.engine);
    });
    usePlayerStore.getState().switchToBrowserVoice();

    expect(useSettingsStore.getState().engine).toBe('browser');
    expect(usePlayerStore.getState().error).toBeNull();
    expect(openai.raw.dispose).toHaveBeenCalled();
    expect(next.raw.play).toHaveBeenCalledWith(items, 2);

    // Events from the disposed engine are ignored; the new one drives the store.
    openai.emit('statechange', 'idle');
    expect(usePlayerStore.getState().status).not.toBe('idle');
    next.emit('statechange', 'playing');
    expect(usePlayerStore.getState().status).toBe('playing');
  });

  it('previous restarts after 3 s and goes back before that', () => {
    usePlayerStore.getState().playAll(paper);
    fake.emit('itemstart', 2);
    vi.advanceTimersByTime(3500);
    usePlayerStore.getState().previous();
    expect(fake.raw.skipTo).toHaveBeenLastCalledWith(2);

    fake.emit('itemstart', 2);
    vi.advanceTimersByTime(1000);
    usePlayerStore.getState().previous();
    expect(fake.raw.skipTo).toHaveBeenLastCalledWith(1);
  });

  it('next skips forward; toggle pauses and resumes', () => {
    usePlayerStore.getState().playAll(paper);
    fake.emit('itemstart', 0);
    usePlayerStore.getState().next();
    expect(fake.raw.skipTo).toHaveBeenLastCalledWith(1);

    fake.emit('statechange', 'playing');
    usePlayerStore.getState().toggle();
    expect(fake.raw.pause).toHaveBeenCalled();
    fake.emit('statechange', 'paused');
    usePlayerStore.getState().toggle();
    expect(fake.raw.resume).toHaveBeenCalled();
  });

  it('stop resets to idle but keeps the paper id', () => {
    usePlayerStore.getState().playAll(paper);
    fake.emit('itemstart', 1);
    usePlayerStore.getState().stop();
    expect(fake.raw.stop).toHaveBeenCalled();
    const s = usePlayerStore.getState();
    expect(s).toMatchObject({ status: 'idle', paperId: 'p1', items: [], currentBlockId: null });
  });

  it('a voice change during playback replaces the engine and plays from the current index', () => {
    useSettingsStore.setState({ engine: 'openai', openaiKey: 'sk-x', openaiVoice: 'coral' });
    const old = fakeEngine('openai');
    __setEngineForTests(old.engine);
    usePlayerStore.getState().playAll(paper);
    old.emit('itemstart', 2);
    old.emit('statechange', 'playing');
    const items = usePlayerStore.getState().items;

    const next = fakeEngine('openai');
    __setEngineBuilderForTests(() => next.engine);
    useSettingsStore.getState().set({ openaiVoice: 'nova' });

    expect(old.raw.dispose).toHaveBeenCalled();
    expect(next.raw.play).toHaveBeenCalledWith(items, 2);
    next.emit('statechange', 'playing');
    expect(usePlayerStore.getState().status).toBe('playing');
    expect(usePlayerStore.getState().index).toBe(2);
  });

  it('a key change while paused keeps the index and leaves the new engine paused', () => {
    useSettingsStore.setState({ engine: 'openai', openaiKey: 'sk-x' });
    const old = fakeEngine('openai');
    __setEngineForTests(old.engine);
    usePlayerStore.getState().playAll(paper);
    old.emit('itemstart', 2);
    old.emit('statechange', 'paused');

    const next = fakeEngine('openai');
    next.raw.pause.mockImplementation(() => next.emit('statechange', 'paused'));
    __setEngineBuilderForTests(() => next.engine);
    useSettingsStore.getState().set({ openaiKey: 'sk-y' });

    expect(next.raw.play).toHaveBeenCalledWith(usePlayerStore.getState().items, 2);
    expect(next.raw.pause).toHaveBeenCalled();
    expect(usePlayerStore.getState().status).toBe('paused');
    expect(usePlayerStore.getState().index).toBe(2);
  });

  it('pause and resume are explicit: resume while playing does not pause', () => {
    usePlayerStore.getState().playAll(paper);
    fake.emit('statechange', 'playing');
    usePlayerStore.getState().resume();
    expect(fake.raw.pause).not.toHaveBeenCalled();
    usePlayerStore.getState().pause();
    expect(fake.raw.pause).toHaveBeenCalledTimes(1);
    fake.emit('statechange', 'paused');
    usePlayerStore.getState().pause();
    expect(fake.raw.pause).toHaveBeenCalledTimes(1);
    usePlayerStore.getState().resume();
    expect(fake.raw.resume).toHaveBeenCalledTimes(1);
  });

  it('resume after the article ended (lock-screen play) restarts from the top', () => {
    usePlayerStore.getState().playAll(paper, 's1-b3');
    const last = usePlayerStore.getState().items.length - 1;
    fake.emit('itemstart', last);
    fake.emit('statechange', 'idle');
    fake.raw.play.mockClear();
    usePlayerStore.getState().resume();
    expect(fake.raw.play).toHaveBeenCalledWith(expect.any(Array), 0);
  });

  it('media session play and pause call resume and pause, not toggle', () => {
    const handlers: Record<string, () => void> = {};
    const fakeSession = {
      playbackState: 'none',
      metadata: null as unknown,
      setActionHandler: (k: string, fn: () => void) => (handlers[k] = fn),
    };
    vi.stubGlobal('MediaMetadata', class { constructor(public init: unknown) { Object.assign(this, init as object); } });
    Object.defineProperty(navigator, 'mediaSession', { value: fakeSession, configurable: true });
    try {
      usePlayerStore.getState().playAll(paper);
      fake.emit('itemstart', 0);
      fake.emit('statechange', 'playing');
      handlers.play();
      expect(fake.raw.pause).not.toHaveBeenCalled();
      handlers.pause();
      expect(fake.raw.pause).toHaveBeenCalledTimes(1);
      fake.emit('statechange', 'paused');
      handlers.pause();
      expect(fake.raw.pause).toHaveBeenCalledTimes(1);
      expect(fake.raw.resume).not.toHaveBeenCalled();
      handlers.play();
      expect(fake.raw.resume).toHaveBeenCalledTimes(1);
    } finally {
      delete (navigator as unknown as Record<string, unknown>).mediaSession;
      vi.unstubAllGlobals();
    }
  });

  it('removing the playing paper stops the player and leaves no progress entry', async () => {
    vi.useRealTimers(); // IndexedDB needs real timers
    usePlayerStore.getState().playAll(paper);
    fake.emit('itemstart', 1);
    await useLibraryStore.getState().remove('p1');
    expect(fake.raw.stop).toHaveBeenCalled();
    expect(usePlayerStore.getState().status).toBe('idle');
    // A late event from the engine must not write progress for the deleted paper.
    fake.emit('itemstart', 2);
    expect(useProgressStore.getState().get('p1')).toBeUndefined();
    expect(useLibraryStore.getState().entries).toEqual([]);
  });

  it('removing another paper leaves playback alone', async () => {
    vi.useRealTimers();
    useLibraryStore.getState().upsert({ ...entry, id: 'other' });
    usePlayerStore.getState().playAll(paper);
    await useLibraryStore.getState().remove('other');
    expect(fake.raw.stop).not.toHaveBeenCalled();
  });

  it('Clear all stops the player', async () => {
    vi.useRealTimers();
    usePlayerStore.getState().playAll(paper);
    fake.emit('itemstart', 1);
    await useLibraryStore.getState().clear();
    expect(fake.raw.stop).toHaveBeenCalled();
    fake.emit('itemstart', 2);
    expect(useProgressStore.getState().byPaper).toEqual({});
  });

  it('settings changes while idle do not start playback', () => {
    const next = fakeEngine();
    __setEngineBuilderForTests(() => next.engine);
    useSettingsStore.getState().set({ browserVoice: 'Some Voice' });
    expect(next.raw.play).not.toHaveBeenCalled();
  });
});
