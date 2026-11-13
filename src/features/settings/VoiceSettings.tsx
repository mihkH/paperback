import { useEffect, useState } from 'react';
import { OpenAIKeyField } from './OpenAIKeyField';
import { useSettingsStore } from './settingsStore';
import styles from './Settings.module.css';

export const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'nova', 'onyx', 'sage', 'shimmer', 'verse'];

const readVoices = (): SpeechSynthesisVoice[] =>
  typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();

/** English voices first; getVoices() can be empty until `voiceschanged` fires. */
function useBrowserVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState(readVoices);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const update = () => setVoices(speechSynthesis.getVoices());
    update();
    speechSynthesis.addEventListener?.('voiceschanged', update);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', update);
  }, []);
  const isEn = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith('en');
  return [...voices.filter(isEn), ...voices.filter((v) => !isEn(v))];
}

export function VoiceSettings() {
  const engine = useSettingsStore((s) => s.engine);
  const openaiKey = useSettingsStore((s) => s.openaiKey);
  const openaiVoice = useSettingsStore((s) => s.openaiVoice);
  const browserVoice = useSettingsStore((s) => s.browserVoice);
  const set = useSettingsStore((s) => s.set);
  const voices = useBrowserVoices();

  return (
    <section className={styles.section} aria-labelledby="settings-voice">
      <h2 id="settings-voice" className={styles.heading}>
        Voice
      </h2>
      <fieldset className={styles.fieldset}>
        <legend className={styles.legend}>Voice engine</legend>
        <label className={styles.option}>
          <input type="radio" name="engine" checked={engine === 'browser'} onChange={() => set({ engine: 'browser' })} />
          Browser voice (free, keep the screen on)
        </label>
        <label className={styles.option}>
          <input
            type="radio"
            name="engine"
            checked={engine === 'openai'}
            disabled={!openaiKey}
            onChange={() => set({ engine: 'openai' })}
          />
          OpenAI voice (your own key, works with the screen locked)
        </label>
      </fieldset>

      <div className={styles.field}>
        <label htmlFor="browser-voice" className={styles.label}>
          Browser voice
        </label>
        <select
          id="browser-voice"
          className={styles.select}
          value={browserVoice ?? ''}
          onChange={(e) => set({ browserVoice: e.target.value || null })}
        >
          <option value="">System default</option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.name}>
              {v.name} ({v.lang})
            </option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label htmlFor="openai-voice" className={styles.label}>
          OpenAI voice
        </label>
        <select
          id="openai-voice"
          className={styles.select}
          value={openaiVoice}
          onChange={(e) => set({ openaiVoice: e.target.value })}
        >
          {OPENAI_VOICES.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      <OpenAIKeyField />
    </section>
  );
}
