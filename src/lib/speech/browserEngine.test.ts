import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBrowserEngine } from './browserEngine';
import type { SpeechError } from './SpeechEngine';
import type { SpeechItem } from '../parsing/speechText';

class FakeUtterance {
  text: string;
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  lang = '';
  onend: ((e: Event) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function makeSynth() {
  const spoken: FakeUtterance[] = [];
  const synth = {
    speak: vi.fn((u: FakeUtterance) => {
      spoken.push(u);
    }),
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    getVoices: vi.fn(() => [] as SpeechSynthesisVoice[]),
  };
  const finishCurrent = () => spoken.at(-1)?.onend?.(new Event('end'));
  return { synth: synth as unknown as SpeechSynthesis, raw: synth, spoken, finishCurrent };
}

const item = (n: number, text: string): SpeechItem => ({ blockId: `b${n}`, sectionId: 's', text });

beforeEach(() => {
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createBrowserEngine', () => {
  it('speaks one utterance per sentence and fires itemstart per item', () => {
    const { synth, raw, spoken, finishCurrent } = makeSynth();
    const engine = createBrowserEngine({ synth });
    const starts: number[] = [];
    const end = vi.fn();
    engine.on('itemstart', (i) => starts.push(i));
    engine.on('end', end);

    engine.play([item(0, 'First one. Second one.'), item(1, 'Third one! Fourth one?')], 0);
    for (let i = 0; i < 4; i++) finishCurrent();

    expect(raw.speak).toHaveBeenCalledTimes(4);
    expect(spoken.map((u) => u.text)).toEqual(['First one.', 'Second one.', 'Third one!', 'Fourth one?']);
    expect(starts).toEqual([0, 1]);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('maps rate to utterance.rate from the next utterance', () => {
    const { synth, spoken, finishCurrent } = makeSynth();
    const engine = createBrowserEngine({ synth });
    engine.play([item(0, 'One. Two.')], 0);
    engine.setRate(1.75);
    expect(spoken[0].rate).toBe(1);
    finishCurrent();
    expect(spoken[1].rate).toBe(1.75);
  });

  it('waits for the voice list before the first sentence so the chosen voice is used', () => {
    const { synth, raw, spoken } = makeSynth();
    const listeners: (() => void)[] = [];
    Object.assign(raw, {
      addEventListener: vi.fn((_: string, fn: () => void) => listeners.push(fn)),
      removeEventListener: vi.fn(),
    });
    const emma = { name: 'Emma', lang: 'en-US' } as SpeechSynthesisVoice;
    const engine = createBrowserEngine({ synth, voiceName: 'Emma' });

    engine.play([item(0, 'Hello there.')], 0);
    expect(raw.speak).not.toHaveBeenCalled();

    raw.getVoices.mockReturnValue([emma]);
    listeners.forEach((fn) => fn());
    expect(spoken).toHaveLength(1);
    expect(spoken[0].voice).toBe(emma);
    expect(spoken[0].lang).toBe('en-US');
  });

  it('emits unsupported when speechSynthesis is missing', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    const engine = createBrowserEngine();
    const errors: SpeechError[] = [];
    engine.on('error', (e) => errors.push(e));
    engine.play([item(0, 'Hello.')], 0);
    expect(errors.map((e) => e.code)).toEqual(['unsupported']);
  });

  it('pause cancels speech and resume restarts the current sentence', () => {
    const { synth, raw, spoken } = makeSynth();
    const engine = createBrowserEngine({ synth });
    const states: string[] = [];
    engine.on('statechange', (s) => states.push(s));
    engine.play([item(0, 'One. Two.')], 0);
    engine.pause();
    expect(raw.cancel).toHaveBeenCalled();
    // A cancel fires onend on the interrupted utterance; it must not advance.
    spoken[0].onend?.(new Event('end'));
    expect(states.at(-1)).toBe('paused');
    engine.resume();
    expect(spoken.at(-1)?.text).toBe('One.');
    expect(states.at(-1)).toBe('playing');
  });

  it('dispose cancels speech and ignores later utterance ends', () => {
    const { synth, raw, finishCurrent } = makeSynth();
    const engine = createBrowserEngine({ synth });
    const starts: number[] = [];
    const end = vi.fn();
    engine.on('itemstart', (i) => starts.push(i));
    engine.on('end', end);
    engine.play([item(0, 'One. Two.'), item(1, 'Three.')], 0);
    engine.dispose();
    expect(raw.cancel).toHaveBeenCalled();
    finishCurrent();
    expect(raw.speak).toHaveBeenCalledTimes(1);
    expect(starts).toEqual([0]);
    expect(end).not.toHaveBeenCalled();
  });
});
