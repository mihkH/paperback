import { Link } from 'react-router-dom';
import type { Completeness } from '../../lib/parsing/model';
import styles from './CompletenessBanner.module.css';

const MESSAGES: Record<Exclude<Completeness, 'full'>, string> = {
  'abstract-only': 'Only the abstract was available. Upload the PDF to get the full paper.',
  partial: 'Parts of this paper may be missing. Upload the PDF for the complete text.',
};

export function CompletenessBanner({ completeness }: { completeness: Completeness }) {
  if (completeness === 'full') return null;
  return (
    <div className={styles.banner} role="note">
      <p className={styles.text}>{MESSAGES[completeness]}</p>
      <Link to="/" className={styles.link}>
        Back to library
      </Link>
    </div>
  );
}
