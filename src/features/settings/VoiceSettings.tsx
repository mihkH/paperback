import { useEffect, useState } from 'react';
import { useSettingsStore } from './settingsStore';
import styles from './Settings.module.css';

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
  const browserVoice = useSettingsStore((s) => s.browserVoice);
  const set = useSettingsStore((s) => s.set);
  const voices = useBrowserVoices();

  return (
    <section className={styles.section} aria-labelledby="settings-voice">
      <h2 id="settings-voice" className={styles.heading}>
        Voice
      </h2>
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
    </section>
  );
}
