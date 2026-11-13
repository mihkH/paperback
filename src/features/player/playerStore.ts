import { create } from 'zustand';
import { allBlocks, paragraphCount, type Paper } from '../../lib/parsing/model';
import { buildQueue, buildSingle, type SpeechItem } from '../../lib/parsing/speechText';
import type { SpeechEngine, SpeechErrorCode } from '../../lib/speech/SpeechEngine';
import { setMediaPlaybackState, setMediaSession } from '../../lib/speech/mediaSession';
import { useLibraryStore } from '../library/libraryStore';
import { useProgressStore } from '../reader/progressStore';
import { useSettingsStore } from '../settings/settingsStore';
import { engineSettingsKey, getEngine, onEngineReplace } from './engineFactory';

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused';

export const ERROR_MESSAGES: Record<SpeechErrorCode, string> = {
  auth: 'Your OpenAI key was rejected. Check it in Settings.',
  quota: 'Your OpenAI account is out of credit or hit its limit.',
  network: "Couldn't reach the voice service. Check your connection.",
  unsupported: "This browser can't read aloud. Try Chrome or Safari.",
  unknown: 'Playback stopped unexpectedly.',
};

const RESTART_AFTER_MS = 3000;

const mediaState = (s: PlayerStatus): 'playing' | 'paused' | 'none' =>
  s === 'playing' || s === 'loading' ? 'playing' : s === 'paused' ? 'paused' : 'none';

type State = {
  paperId: string | null;
  mode: 'all' | 'single';
  items: SpeechItem[];
  index: number;
  status: PlayerStatus;
  currentBlockId: string | null;
  error: { code: SpeechErrorCode; message: string } | null;
  playAll(paper: Paper, fromBlockId?: string): void;
  playBlock(paper: Paper, blockId: string): void;
  toggle(): void;
  next(): void;
  previous(): void;
  stop(): void;
  setRate(r: number): void;
  switchToBrowserVoice(): void;
};

let subscribed: SpeechEngine | null = null;
let unsubscribe: (() => void) | null = null;
let currentPaper: Paper | null = null;
let itemStartedAt = 0;

const detach = () => {
  unsubscribe?.();
  unsubscribe = null;
  subscribed = null;
};
// Unsubscribe from an engine before the factory disposes it, so its final events are not seen.
onEngineReplace(detach);

let resyncRef: (wasPlaying: boolean) => void = () => {};

export const usePlayerStore = create<State>((set, get) => {
  const updateProgress = (paperId: string, blockId: string) => {
    useProgressStore.getState().set(paperId, blockId);
    const paper = currentPaper;
    if (!paper || paper.id !== paperId) return;
    const paragraphs = allBlocks(paper).filter(({ block }) => block.kind === 'paragraph');
    const pos = paragraphs.findIndex(({ block }) => block.id === blockId);
    if (pos < 0) return; // figure caption: keep the previous percentage
    const entry = useLibraryStore.getState().entries.find((e) => e.id === paperId);
    if (!entry) return;
    const progressPct = Math.round((100 * (pos + 1)) / paragraphCount(paper));
    useLibraryStore.getState().upsert({ ...entry, progressPct });
  };

  const announce = () => {
    const paper = currentPaper;
    if (!paper) return;
    const blockId = get().currentBlockId;
    const section = allBlocks(paper).find(({ block }) => block.id === blockId)?.section;
    setMediaSession(
      { title: paper.title, artist: paper.authors.join(', '), album: section?.heading },
      {
        play: () => get().toggle(),
        pause: () => get().toggle(),
        previoustrack: () => get().previous(),
        nexttrack: () => get().next(),
      },
      mediaState(get().status),
    );
  };

  const attach = (): SpeechEngine => {
    const engine = getEngine();
    if (engine === subscribed) return engine;
    detach();
    subscribed = engine;
    const offs = [
      engine.on('itemstart', (i) => {
        const { items, mode, paperId } = get();
        const item = items[i];
        if (!item) return;
        itemStartedAt = Date.now();
        set({ index: i, currentBlockId: item.blockId });
        if (mode === 'all' && paperId) updateProgress(paperId, item.blockId);
        announce();
      }),
      engine.on('statechange', (s) => {
        set({ status: s });
        setMediaPlaybackState(mediaState(s));
      }),
      engine.on('error', (e) => {
        set({ status: 'paused', error: { code: e.code, message: ERROR_MESSAGES[e.code] } });
      }),
    ];
    unsubscribe = () => offs.forEach((off) => off());
    return engine;
  };

  const startPlayback = (engine: SpeechEngine, items: SpeechItem[], index: number) => {
    engine.setRate(useSettingsStore.getState().rate);
    itemStartedAt = Date.now();
    engine.play(items, index);
  };

  const start = (paper: Paper, mode: 'all' | 'single', items: SpeechItem[], index: number) => {
    if (items.length === 0) return;
    const engine = attach();
    currentPaper = paper;
    set({ paperId: paper.id, mode, items, index, currentBlockId: items[index].blockId, error: null });
    startPlayback(engine, items, index);
  };

  resyncRef = (wasPlaying) => {
    const { items, index } = get();
    const engine = attach();
    startPlayback(engine, items, index);
    if (!wasPlaying) engine.pause();
  };

  return {
    paperId: null,
    mode: 'all',
    items: [],
    index: 0,
    status: 'idle',
    currentBlockId: null,
    error: null,

    playAll(paper, fromBlockId) {
      const items = buildQueue(paper, { readCaptions: useSettingsStore.getState().readCaptions });
      let index = 0;
      if (fromBlockId) {
        const exact = items.findIndex((it) => it.blockId === fromBlockId);
        if (exact >= 0) index = exact;
        else {
          const order = new Map(allBlocks(paper).map(({ block }, i) => [block.id, i]));
          const from = order.get(fromBlockId);
          if (from !== undefined) {
            const next = items.findIndex((it) => (order.get(it.blockId) ?? -1) >= from);
            index = next >= 0 ? next : 0;
          }
        }
      }
      start(paper, 'all', items, index);
    },

    playBlock(paper, blockId) {
      start(paper, 'single', buildSingle(paper, blockId), 0);
    },

    toggle() {
      const { status } = get();
      if (status === 'playing' || status === 'loading') attach().pause();
      else if (status === 'paused') {
        set({ error: null });
        attach().resume();
      }
    },

    next() {
      const { index, items } = get();
      if (index + 1 < items.length) attach().skipTo(index + 1);
    },

    previous() {
      const { index } = get();
      const restart = Date.now() - itemStartedAt > RESTART_AFTER_MS;
      attach().skipTo(restart ? index : Math.max(0, index - 1));
    },

    stop() {
      attach().stop();
      set({ status: 'idle', items: [], currentBlockId: null, index: 0, error: null });
    },

    setRate(r) {
      useSettingsStore.getState().set({ rate: r });
      attach().setRate(r);
    },

    switchToBrowserVoice() {
      const { items, index } = get();
      set({ error: null });
      switching = true;
      try {
        useSettingsStore.getState().set({ engine: 'browser' });
      } finally {
        switching = false;
      }
      lastEngineKey = engineSettingsKey();
      startPlayback(attach(), items, index);
    },
  };
});

let switching = false;
let lastEngineKey = engineSettingsKey();

// Settings that select the engine changed mid-session: replace the engine now so the
// store never points at a queue the live engine doesn't have.
useSettingsStore.subscribe(() => {
  const key = engineSettingsKey();
  if (key === lastEngineKey || switching) return;
  lastEngineKey = key;
  const { status, items } = usePlayerStore.getState();
  if (status === 'idle' || items.length === 0) return;
  const wasPlaying = status === 'playing' || status === 'loading';
  resyncRef(wasPlaying);
});
