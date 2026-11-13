import { IconButton } from '../../components/ui/IconButton';
import styles from './ParagraphBlock.module.css';

type Props = { id: string; text: string; current: boolean; onPlay(): void };

export function ParagraphBlock({ id, text, current, onPlay }: Props) {
  return (
    <div id={id} className={styles.paragraph} data-current={current ? 'true' : undefined}>
      <p className={styles.text}>{text}</p>
      <IconButton aria-label="Play this paragraph" onClick={onPlay}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M8 5v14l11-7z" />
        </svg>
      </IconButton>
    </div>
  );
}
