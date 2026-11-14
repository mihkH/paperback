import { useState } from 'react';
import { Link } from 'react-router-dom';
import { IconButton } from '../../components/ui/IconButton';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { formatRelativeTime } from '../../lib/format';
import type { LibraryEntry } from '../../lib/parsing/model';
import styles from './PaperListItem.module.css';

export function sourceLabel(e: LibraryEntry): string {
  if (e.origin === 'upload') return e.fileName ?? 'Uploaded PDF';
  try {
    return new URL(e.url ?? '').hostname.replace(/^www\./, '');
  } catch {
    return e.url ?? '';
  }
}

type Props = { entry: LibraryEntry; onRemove(entry: LibraryEntry): void };

export function PaperListItem({ entry, onRemove }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <li className={styles.item} onKeyDown={(e) => e.key === 'Escape' && setMenuOpen(false)}>
      <Link to={`/read/${entry.id}`} className={styles.link}>
        <span className={styles.title}>{entry.title}</span>
        <span className={styles.meta}>
          <span className={styles.source}>{sourceLabel(entry)}</span>
          {entry.completeness === 'abstract-only' && <span className={styles.badge}>Abstract only</span>}
          {entry.completeness === 'partial' && <span className={styles.badge}>Partial</span>}
          <span>{formatRelativeTime(entry.lastOpenedAt)}</span>
        </span>
        <ProgressBar value={entry.progressPct} label={`Progress for ${entry.title}`} />
      </Link>
      <div className={styles.menuWrap}>
        <IconButton
          aria-label={`More options for ${entry.title}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </IconButton>
        {menuOpen && (
          <div className={styles.menu} role="menu">
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
              onClick={() => {
                setMenuOpen(false);
                onRemove(entry);
              }}
            >
              Remove
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
