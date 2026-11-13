import { formatRate } from '../player/SpeedControl';
import { usePlayerStore } from '../player/playerStore';
import { useSettingsStore } from './settingsStore';
import styles from './Settings.module.css';

const THEMES = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

export function ReadingSettings() {
  const rate = useSettingsStore((s) => s.rate);
  const readCaptions = useSettingsStore((s) => s.readCaptions);
  const theme = useSettingsStore((s) => s.theme);
  const set = useSettingsStore((s) => s.set);
  const setRate = usePlayerStore((s) => s.setRate);

  return (
    <>
      <section className={styles.section} aria-labelledby="settings-reading">
        <h2 id="settings-reading" className={styles.heading}>
          Reading
        </h2>
        <div className={styles.field}>
          <label htmlFor="speed" className={styles.label}>
            Speed
          </label>
          <div className={styles.option}>
            <input
              id="speed"
              type="range"
              min={0.75}
              max={2}
              step={0.25}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            />
            <span className={styles.value}>{formatRate(rate)}</span>
          </div>
        </div>
        <label className={styles.option}>
          <input type="checkbox" checked={readCaptions} onChange={(e) => set({ readCaptions: e.target.checked })} />
          Read figure and table captions
        </label>
      </section>

      <section className={styles.section} aria-labelledby="settings-appearance">
        <h2 id="settings-appearance" className={styles.heading}>
          Appearance
        </h2>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Theme</legend>
          {THEMES.map((t) => (
            <label key={t.value} className={styles.option}>
              <input type="radio" name="theme" checked={theme === t.value} onChange={() => set({ theme: t.value })} />
              {t.label}
            </label>
          ))}
        </fieldset>
      </section>
    </>
  );
}
