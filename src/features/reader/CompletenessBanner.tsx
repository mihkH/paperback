import { Link } from 'react-router-dom';
import type { Completeness } from '../../lib/parsing/model';
import styles from './CompletenessBanner.module.css';

export function CompletenessBanner({ completeness }: { completeness: Completeness }) {
  if (completeness !== 'abstract-only') return null;
  return (
    <div className={styles.banner} role="note">
      <p className={styles.text}>Only the abstract was available. Upload the PDF to get the full paper.</p>
      <Link to="/" className={styles.link}>
        Back to library
      </Link>
    </div>
  );
}
