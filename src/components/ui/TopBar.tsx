import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeftIcon } from './icons';
import styles from './TopBar.module.css';

type Props = { leading: ReactNode; title?: ReactNode; trailing?: ReactNode };

/** The floating glass navigation bar every screen starts with. The title is a label, not a heading: each page owns its h1. */
export function TopBar({ leading, title, trailing }: Props) {
  return (
    <header className={styles.wrap}>
      <div className={styles.bar}>
        <div className={styles.leading}>{leading}</div>
        {title ? <span className={styles.title}>{title}</span> : <span className={styles.spacer} />}
        {trailing && <div className={styles.trailing}>{trailing}</div>}
      </div>
    </header>
  );
}

/** "‹ Library": always goes home, so it also works when a paper was opened from a share or a fresh tab. */
export function BackToLibrary() {
  return (
    <Link to="/" className={`${styles.action} ${styles.back}`}>
      <ChevronLeftIcon size={18} />
      <span>Library</span>
    </Link>
  );
}

export { styles as topBarStyles };
