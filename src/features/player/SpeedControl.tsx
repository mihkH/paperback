import { useSettingsStore } from '../settings/settingsStore';
import styles from './PlayerBar.module.css';
import { usePlayerStore } from './playerStore';

export const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

export const nextRate = (rate: number): number => RATES.find((r) => r > rate) ?? RATES[0];

export const formatRate = (rate: number): string => `${Number(rate.toFixed(2))}×`;

export function SpeedControl() {
  const rate = useSettingsStore((s) => s.rate);
  const setRate = usePlayerStore((s) => s.setRate);
  return (
    <button
      type="button"
      className={styles.speed}
      aria-label={`Speed ${formatRate(rate)}`}
      onClick={() => setRate(nextRate(rate))}
    >
      {formatRate(rate)}
    </button>
  );
}
