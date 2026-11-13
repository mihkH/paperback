import type { ImageRef } from '../../lib/parsing/model';
import styles from './FigureBlock.module.css';
import { useImageUrl } from './useImageUrl';

type Props = {
  id: string;
  label?: string;
  caption: string;
  image: ImageRef;
  onOpenMedia(blockId: string): void;
};

export function FigureBlock({ id, label, caption, image, onOpenMedia }: Props) {
  const img = useImageUrl(image);
  const name = label ?? 'figure';
  return (
    <figure id={id} className={styles.figure}>
      <button type="button" className={styles.thumb} aria-label={`Open ${name}`} onClick={() => onOpenMedia(id)}>
        {img.status === 'ready' ? (
          <img src={img.url} alt={label ? `${label}: ${caption}` : caption} className={styles.img} />
        ) : (
          <span className={styles.placeholder}>{img.status === 'missing' ? 'Image not available' : 'Loading image'}</span>
        )}
      </button>
      <figcaption className={styles.caption}>
        {label && <strong>{label}. </strong>}
        {caption}
      </figcaption>
    </figure>
  );
}
