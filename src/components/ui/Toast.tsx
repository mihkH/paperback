import { useEffect } from 'react';
import styles from './Toast.module.css';

export function Toast({ message, onDone, durationMs = 2500 }: { message: string; onDone(): void; durationMs?: number }) {
  useEffect(() => {
    const t = setTimeout(onDone, durationMs);
    return () => clearTimeout(t);
  }, [onDone, durationMs]);
  return (
    <div className={styles.toast} role="status">
      {message}
    </div>
  );
}
