import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOpenAIEngine } from './openaiEngine';
import type { SpeechError } from './SpeechEngine';
import type { SpeechItem } from '../parsing/speechText';

class FakeAudio extends EventTarget {
  src = '';
  playbackRate = 1;
  defaultPlaybackRate = 1;
  paused = true;
  srcHistory: string[] = [];
  play = vi.fn(async () => {
    this.paused = false;
    this.srcHistory.push(this.src);
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  load = vi.fn();
  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }
  fireEnded() {
    this.paused = true;
    this.dispatchEvent(new Event('ended'));
  }
}

const item = (n: number, text = `Paragraph ${n}.`): SpeechItem => ({
  blockId: `b${n}`,
  sectionId: 's1',
  text,
});

const okResponse = () => new Response(new Blob(['mp3'], { type: 'audio/mpeg' }), { status: 200 });

type Call = { url: string; body: { model: string; voice: string; input: string; response_format: string }; headers: Record<string, string> };

function makeFetch(statusFor: (input: string) => number = () => 200) {
  const calls: Call[] = [];
  const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body));
    calls.push({ url: String(url), body, headers: init?.headers as Record<string, string> });
    const status = statusFor(body.input);
    return status === 200 ? okResponse() : new Response('{}', { status });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

let urlCount = 0;
const revoked: string[] = [];

beforeEach(() => {
  urlCount = 0;
  revoked.length = 0;
  URL.createObjectURL = vi.fn(() => `blob:fake/${++urlCount}`);
  URL.revokeObjectURL = vi.fn((u: string) => {
    revoked.push(u);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function setup(statusFor?: (input: string) => number) {
  const audio = new FakeAudio();
  const { fetchImpl, calls } = makeFetch(statusFor);
  const engine = createOpenAIEngine({
    apiKey: 'sk-test',
    voice: 'coral',
    audio: audio as unknown as HTMLAudioElement,
    fetchImpl,
  });
  const starts: number[] = [];
  const states: string[] = [];
  const errors: SpeechError[] = [];
  const end = vi.fn();
  engine.on('itemstart', (i) => starts.push(i));
  engine.on('statechange', (s) => states.push(s));
  engine.on('error', (e) => errors.push(e));
  engine.on('end', end);
  return { audio, engine, calls, starts, states, errors, end };
}

describe('createOpenAIEngine', () => {
  it('plays 3 items in order, prefetching the next item, then ends', async () => {
    const { audio, engine, calls, starts, end } = setup();
    engine.play([item(0), item(1), item(2)], 0);
    await flush();

    expect(starts).toEqual([0]);
    // Item 1 is requested while item 0 is still playing.
    expect(calls.map((c) => c.body.input)).toEqual(['Paragraph 0.', 'Paragraph 1.']);

    audio.fireEnded();
    await flush();
    expect(starts).toEqual([0, 1]);
    expect(calls).toHaveLength(3);

    audio.fireEnded();
    await flush();
    expect(starts).toEqual([0, 1, 2]);
    expect(end).not.toHaveBeenCalled();

    audio.fireEnded();
    await flush();
    expect(end).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(3);
  });

  it('sends the documented request shape', async () => {
    const { engine, calls } = setup();
    engine.play([item(0)], 0);
    await flush();
    expect(calls[0].url).toBe('https://api.openai.com/v1/audio/speech');
    expect(calls[0].body).toEqual({
      model: 'gpt-4o-mini-tts',
      voice: 'coral',
      input: 'Paragraph 0.',
      response_format: 'mp3',
    });
    expect(calls[0].headers.Authorization).toBe('Bearer sk-test');
  });

  it('uses one audio element for all playback, swapping its src', async () => {
    const { audio, engine } = setup();
    const sameInstance = audio;
    engine.play([item(0), item(1), item(2)], 0);
    await flush();
    const first = audio.src;
    audio.fireEnded();
    await flush();
    expect(audio).toBe(sameInstance);
    expect(audio.src).not.toBe(first);
    audio.fireEnded();
    await flush();
    // The first play() is the silent unlock clip, started inside the user gesture.
    expect(audio.srcHistory[0]).toMatch(/^data:audio\/wav/);
    expect(audio.srcHistory.slice(1)).toEqual(['blob:fake/1', 'blob:fake/2', 'blob:fake/3']);
  });

  it('keeps at most 3 object URLs alive', async () => {
    const { audio, engine } = setup();
    engine.play([item(0), item(1), item(2), item(3), item(4)], 0);
    await flush();
    for (let i = 0; i < 4; i++) {
      audio.fireEnded();
      await flush();
      expect(urlCount - revoked.length).toBeLessThanOrEqual(3);
    }
  });

  it('splits a 4500-char item into 2 requests of at most 4000 chars', async () => {
    const sentence = 'This sentence is exactly fifty characters long ok. ';
    const text = sentence.repeat(90).trim();
    expect(text.length).toBeGreaterThan(4400);
    const { audio, engine, calls, starts, end } = setup();
    engine.play([{ blockId: 'b0', sectionId: 's1', text }], 0);
    await flush();
    audio.fireEnded();
    await flush();
    expect(calls).toHaveLength(2);
    for (const c of calls) expect(c.body.input.length).toBeLessThanOrEqual(4000);
    expect(starts).toEqual([0]);
    audio.fireEnded();
    await flush();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('reports auth on a 401 mid-queue, pauses and stops advancing', async () => {
    const { audio, engine, starts, states, errors } = setup((input) => (input === 'Paragraph 1.' ? 401 : 200));
    engine.play([item(0), item(1), item(2)], 0);
    await flush();
    // The prefetch of item 1 failed, but item 0 is still playing: no error yet.
    expect(errors).toEqual([]);
    audio.fireEnded();
    await flush();
    expect(errors).toHaveLength(1);
    expect(errors[0].code).toBe('auth');
    expect(states.at(-1)).toBe('paused');
    expect(starts).not.toContain(2);
  });

  it('maps 403 to auth and 429 to quota', async () => {
    for (const [status, code] of [
      [403, 'auth'],
      [429, 'quota'],
    ] as const) {
      const { engine, errors, states } = setup(() => status);
      engine.play([item(0)], 0);
      await flush();
      expect(errors.map((e) => e.code)).toEqual([code]);
      expect(states.at(-1)).toBe('paused');
    }
  });

  it('maps a fetch rejection to network', async () => {
    const audio = new FakeAudio();
    const engine = createOpenAIEngine({
      apiKey: 'k',
      voice: 'coral',
      audio: audio as unknown as HTMLAudioElement,
      fetchImpl: (async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch,
    });
    const errors: SpeechError[] = [];
    engine.on('error', (e) => errors.push(e));
    engine.play([item(0)], 0);
    await flush();
    expect(errors.map((e) => e.code)).toEqual(['network']);
  });

  it('emits loading then playing, and pause/resume use the same element', async () => {
    const { audio, engine, states } = setup();
    engine.play([item(0), item(1)], 0);
    expect(states).toEqual(['loading']);
    await flush();
    expect(states).toEqual(['loading', 'playing']);
    engine.pause();
    expect(audio.pause).toHaveBeenCalled();
    expect(states.at(-1)).toBe('paused');
    const before = audio.srcHistory.length;
    engine.resume();
    await flush();
    expect(states.at(-1)).toBe('playing');
    expect(audio.srcHistory.slice(before)).toEqual(['blob:fake/1']);
  });

  it('setRate applies immediately to playbackRate', async () => {
    const { audio, engine } = setup();
    engine.play([item(0), item(1)], 0);
    await flush();
    engine.setRate(1.5);
    expect(audio.playbackRate).toBe(1.5);
    audio.fireEnded();
    await flush();
    expect(audio.playbackRate).toBe(1.5);
  });

  it('skipTo jumps to an index and ignores out-of-range indices', async () => {
    const { engine, starts } = setup();
    engine.play([item(0), item(1), item(2)], 0);
    await flush();
    engine.skipTo(2);
    await flush();
    expect(starts).toEqual([0, 2]);
    engine.skipTo(7);
    engine.skipTo(-1);
    await flush();
    expect(starts).toEqual([0, 2]);
  });

  it('stop releases everything and goes idle', async () => {
    const { audio, engine, states } = setup();
    engine.play([item(0), item(1)], 0);
    await flush();
    engine.stop();
    expect(states.at(-1)).toBe('idle');
    expect(audio.src).toBe('');
    expect(urlCount - revoked.length).toBe(0);
  });

  it('dispose stops playback and removes its audio listeners', async () => {
    const { audio, engine, starts, end } = setup();
    engine.play([item(0), item(1)], 0);
    await flush();
    engine.dispose();
    const before = starts.length;
    audio.fireEnded();
    await flush();
    expect(starts.length).toBe(before);
    expect(end).not.toHaveBeenCalled();
    engine.play([item(0)], 0);
    await flush();
    expect(starts.length).toBe(before);
  });
});
