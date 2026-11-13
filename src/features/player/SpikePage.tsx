import { useEffect, useRef, useState } from 'react';
import type { SpeechItem } from '../../lib/parsing/speechText';
import { createOpenAIEngine } from '../../lib/speech/openaiEngine';
import type { SpeechEngine, SpeechErrorCode, SpeechState } from '../../lib/speech/SpeechEngine';
import { setMediaPlaybackState, setMediaSession } from '../../lib/speech/mediaSession';

// Dev-only playback spike (spec 8.13): proves the OpenAI engine keeps playing
// paragraph after paragraph with the screen locked.

const VOICES = ['coral', 'alloy', 'ash', 'ballad', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];

const PARAGRAPHS = [
  'Paragraph one. Coral reefs cover less than one percent of the ocean floor, yet they support roughly a quarter of all known marine species. This study surveyed forty reef sites across the Indo-Pacific over a period of six years, recording coral cover, fish abundance and water temperature at each visit. We found that sites exposed to repeated marine heatwaves lost on average a third of their live coral cover, while sheltered sites in deeper water remained broadly stable. Fish communities followed the same pattern, with herbivorous species declining first and most sharply.',
  'Paragraph two. To measure coral cover we used photo quadrats placed every two metres along fixed fifty metre transects. Each image was annotated by two independent observers, and disagreements were resolved by a third. Water temperature was logged every thirty minutes by loggers fixed to the reef at five and fifteen metres depth. We defined a marine heatwave as any period of at least five consecutive days during which temperature exceeded the ninetieth percentile of the local climatological baseline for that time of year.',
  'Paragraph three. Across all sites, the number of heatwave days per year was the strongest single predictor of coral loss, explaining more of the variation than depth, distance from shore or local fishing pressure. The relationship was not linear. Below roughly twenty heatwave days per year, coral cover changed little. Above that threshold, losses rose steeply, and sites that crossed it in two consecutive years rarely recovered within the study period. This suggests that recovery time between events matters as much as their intensity.',
  'Paragraph four. Recovery, where it happened, was driven mostly by fast growing branching corals, which recolonised open space within two to three years. Massive corals, which grow slowly but tolerate heat better, made up a growing share of the surviving community. As a result, reefs that recovered did not return to their earlier state. They were flatter, less structurally complex and offered fewer hiding places for juvenile fish, which may explain why fish numbers lagged behind coral recovery at most sites.',
  'Paragraph five. Our results support management that protects reefs in deeper, cooler water as refuges, and that reduces local stresses such as pollution and overfishing so that reefs can recover between heatwaves. They also show that coral cover alone is a poor summary of reef health. Monitoring programmes should record structural complexity and community composition as well. Finally, the threshold we observed offers a practical early warning sign that managers can track using freely available satellite temperature data.',
];

const ERROR_TEXT: Record<SpeechErrorCode, string> = {
  auth: 'Playback stopped: the OpenAI key was not accepted.',
  quota: 'Playback stopped: the OpenAI account is out of quota or rate limited.',
  network: 'Playback stopped: could not reach OpenAI. Check the connection.',
  unsupported: 'Playback stopped: this browser cannot play this voice.',
  unknown: 'Playback stopped because of an unexpected problem.',
};

const ITEMS: SpeechItem[] = PARAGRAPHS.map((text, i) => ({ blockId: `spike-${i}`, sectionId: 'spike', text }));

export function SpikePage() {
  const [apiKey, setApiKey] = useState('');
  const [voice, setVoice] = useState('coral');
  const [index, setIndex] = useState<number | null>(null);
  const [state, setState] = useState<SpeechState>('idle');
  const [message, setMessage] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const engineRef = useRef<SpeechEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const indexRef = useRef(0);

  useEffect(() => () => engineRef.current?.stop(), []);

  const addLog = (line: string) =>
    setLog((l) => [`${new Date().toLocaleTimeString()} ${line}`, ...l].slice(0, 50));

  const registerMedia = (i: number) =>
    setMediaSession(
      { title: `Spike paragraph ${i + 1} of ${ITEMS.length}`, artist: 'Paperback' },
      {
        play: () => engineRef.current?.resume(),
        pause: () => engineRef.current?.pause(),
        previoustrack: () => engineRef.current?.skipTo(Math.max(0, indexRef.current - 1)),
        nexttrack: () => engineRef.current?.skipTo(indexRef.current + 1),
      },
    );

  const play = () => {
    engineRef.current?.stop();
    setMessage('');
    const engine = createOpenAIEngine({ apiKey: apiKey.trim(), voice, audio: audioRef.current ?? undefined });
    engine.on('itemstart', (i) => {
      indexRef.current = i;
      setIndex(i);
      registerMedia(i); // re-register after each swap (iOS)
      addLog(`itemstart ${i + 1}`);
    });
    engine.on('statechange', (s) => {
      setState(s);
      if (s === 'playing') setMediaPlaybackState('playing');
      else if (s === 'paused') setMediaPlaybackState('paused');
      else if (s === 'idle') setMediaPlaybackState('none');
      addLog(`state ${s}`);
    });
    engine.on('error', (e) => {
      setMessage(ERROR_TEXT[e.code]);
      addLog(`error ${e.code}`);
    });
    engine.on('end', () => addLog('end'));
    engineRef.current = engine;
    engine.play(ITEMS, 0);
  };

  return (
    <section style={{ display: 'grid', gap: 12 }}>
      <h1>Playback spike</h1>
      <label style={{ display: 'grid', gap: 4 }}>
        OpenAI key (not saved)
        <input
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          style={{ minHeight: 44 }}
        />
      </label>
      <label style={{ display: 'grid', gap: 4 }}>
        Voice
        <select value={voice} onChange={(e) => setVoice(e.target.value)} style={{ minHeight: 44 }}>
          {VOICES.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={play} disabled={!apiKey.trim()} style={{ minHeight: 44 }}>
        Play 5 paragraphs
      </button>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => engineRef.current?.pause()} style={{ minHeight: 44, flex: 1 }}>
          Pause
        </button>
        <button type="button" onClick={() => engineRef.current?.resume()} style={{ minHeight: 44, flex: 1 }}>
          Resume
        </button>
        <button type="button" onClick={() => engineRef.current?.stop()} style={{ minHeight: 44, flex: 1 }}>
          Stop
        </button>
      </div>
      <p aria-live="polite">
        Paragraph: {index === null ? '–' : `${index + 1} of ${ITEMS.length}`} · State: {state}
      </p>
      {message && <p role="alert">{message}</p>}
      <audio ref={audioRef} preload="auto" />
      <ol reversed style={{ fontSize: 12, fontFamily: 'monospace' }}>
        {log.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ol>
    </section>
  );
}
