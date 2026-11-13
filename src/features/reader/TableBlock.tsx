import type { ImageRef } from '../../lib/parsing/model';
import styles from './TableBlock.module.css';
import { useImageUrl } from './useImageUrl';

type Props = {
  id: string;
  label?: string;
  caption: string;
  html?: string;
  image?: ImageRef;
  onOpenMedia(blockId: string): void;
};

function TableImage({ image, alt, onOpen, name }: { image?: ImageRef; alt: string; onOpen(): void; name: string }) {
  const img = useImageUrl(image);
  return (
    <button type="button" className={styles.thumb} aria-label={`Open ${name}`} onClick={onOpen}>
      {img.status === 'ready' ? (
        <img src={img.url} alt={alt} className={styles.img} />
      ) : (
        <span className={styles.placeholder}>{img.status === 'missing' ? 'Image not available' : 'Loading image'}</span>
      )}
    </button>
  );
}

export function TableBlock({ id, label, caption, html, image, onOpenMedia }: Props) {
  const name = label ?? 'table';
  const open = () => onOpenMedia(id);
  return (
    <figure id={id} className={styles.figure}>
      {html ? (
        <>
          {/* html was sanitised at parse time by blocksFromElements, so it is safe to inject here. */}
          <div
            className={styles.scroll}
            tabIndex={0}
            role="region"
            aria-label={name}
            dangerouslySetInnerHTML={{ __html: html }}
          />
          <button type="button" className={styles.open} onClick={open}>
            {`Open ${name}`}
          </button>
        </>
      ) : (
        <TableImage image={image} alt={label ? `${label}: ${caption}` : caption} onOpen={open} name={name} />
      )}
      <figcaption className={styles.caption}>
        {label && <strong>{label}. </strong>}
        {caption}
      </figcaption>
    </figure>
  );
}
