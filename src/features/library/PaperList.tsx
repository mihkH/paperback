import type { LibraryEntry } from '../../lib/parsing/model';
import { PaperListItem } from './PaperListItem';
import styles from './PaperList.module.css';

type Props = { entries: LibraryEntry[]; onRemove(entry: LibraryEntry): void };

export function PaperList({ entries, onRemove }: Props) {
  if (entries.length === 0) {
    return <p className={styles.empty}>No papers yet. Paste a link to a paper or upload a PDF.</p>;
  }
  return (
    <ul className={styles.list}>
      {entries.map((e) => (
        <PaperListItem key={e.id} entry={e} onRemove={onRemove} />
      ))}
    </ul>
  );
}
