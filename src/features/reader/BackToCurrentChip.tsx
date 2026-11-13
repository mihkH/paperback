import styles from './BackToCurrentChip.module.css';

export function BackToCurrentChip({ onClick }: { onClick(): void }) {
  return (
    <button type="button" className={styles.chip} onClick={onClick}>
      Back to current
    </button>
  );
}
