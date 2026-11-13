import type { Paper } from '../../lib/parsing/model';
import styles from './PaperHeader.module.css';

function isWebUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export function PaperHeader({ paper }: { paper: Paper }) {
  const meta = [paper.journal, paper.published].filter(Boolean).join(' · ');
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{paper.title}</h1>
      {paper.authors.length > 0 && <p className={styles.authors}>{paper.authors.join(', ')}</p>}
      {meta && <p className={styles.meta}>{meta}</p>}
      {isWebUrl(paper.url) && (
        <a className={styles.original} href={paper.url} target="_blank" rel="noopener noreferrer">
          View original
        </a>
      )}
    </header>
  );
}
