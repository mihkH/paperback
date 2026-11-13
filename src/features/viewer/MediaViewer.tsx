import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TransformComponent, TransformWrapper } from 'react-zoom-pan-pinch';
import { useFocusTrap } from '../../components/ui/useFocusTrap';
import type { Block } from '../../lib/parsing/model';
import styles from './MediaViewer.module.css';
import { shouldCloseOnSwipe, useItemScale } from './swipe';
import { useMediaSrc } from './useMediaSrc';

type Item = Extract<Block, { kind: 'figure' | 'table' }>;
type Props = { items: Item[]; startIndex: number; onClose(): void };

function isHttp(url: string | undefined): url is string {
  return !!url && /^https?:\/\//i.test(url);
}

function Content({ item }: { item: Item }) {
  const src = useMediaSrc(item.image);
  const alt = item.label ? `${item.label}: ${item.caption}` : item.caption;

  if (item.kind === 'table' && item.html) {
    return (
      <>
        {/* html was sanitised at parse time by blocksFromElements, so it is safe to inject here. */}
        <div className={styles.table} dangerouslySetInnerHTML={{ __html: item.html }} />
      </>
    );
  }
  if (src.status === 'ready') {
    return <img src={src.url} alt={alt} className={styles.img} onError={src.onError} draggable={false} />;
  }
  if (src.status === 'failed') {
    return (
      <p className={styles.message}>
        Image couldn&apos;t be loaded
        {isHttp(src.originalUrl) && (
          <>
            {' '}
            <a href={src.originalUrl} target="_blank" rel="noopener noreferrer">
              Open the original
            </a>
          </>
        )}
      </p>
    );
  }
  return <p className={styles.message}>{src.status === 'missing' ? 'Image not available' : 'Loading image'}</p>;
}

export function MediaViewer({ items, startIndex, onClose }: Props) {
  const [index, setIndex] = useState(() => Math.min(Math.max(startIndex, 0), Math.max(items.length - 1, 0)));
  const [captionOpen, setCaptionOpen] = useState(() => !window.matchMedia?.('(max-width: 599px)').matches);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const titleId = useId();
  const item = items[index];
  const scale = useItemScale(item?.id ?? '');

  useFocusTrap(dialogRef, closeRef);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!item) return null;

  const onPointerDown = (e: ReactPointerEvent) => {
    swipe.current = scale.get() <= 1 && e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== e.pointerId) return;
    if (shouldCloseOnSwipe(start.y, e.clientY, scale.get(), e.clientX - start.x)) onClose();
  };

  const name = item.label ?? (item.kind === 'table' ? 'Table' : 'Figure');

  return (
    <div ref={dialogRef} className={styles.viewer} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
      <TransformWrapper
        key={item.id}
        minScale={1}
        maxScale={6}
        doubleClick={{ step: 1.5 }}
        onTransformed={(_, state) => {
          scale.set(state.scale);
        }}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            <div className={styles.bar}>
              <span id={titleId} className={styles.title}>
                {name}
              </span>
              <span className={styles.count} aria-live="polite">{`${index + 1} of ${items.length}`}</span>
              <button type="button" className={styles.btn} aria-label="Zoom out" onClick={() => zoomOut()}>
                &minus;
              </button>
              <button type="button" className={styles.btn} aria-label="Zoom in" onClick={() => zoomIn()}>
                +
              </button>
              <button type="button" className={styles.btn} aria-label="Reset zoom" onClick={() => resetTransform()}>
                1:1
              </button>
              <button ref={closeRef} type="button" className={styles.btn} aria-label="Close" onClick={onClose}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div className={styles.stage} onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => (swipe.current = null)}>
              <TransformComponent wrapperClass={styles.zoomWrapper} contentClass={styles.zoomContent}>
                <Content item={item} />
              </TransformComponent>
            </div>
          </>
        )}
      </TransformWrapper>
      <div className={styles.footer}>
        <div className={styles.nav}>
          <button
            type="button"
            className={styles.btn}
            aria-label="Previous figure"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            &lsaquo;
          </button>
          <button type="button" className={styles.captionToggle} onClick={() => setCaptionOpen(!captionOpen)}>
            {captionOpen ? 'Hide caption' : 'Show caption'}
          </button>
          <button
            type="button"
            className={styles.btn}
            aria-label="Next figure"
            disabled={index === items.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            &rsaquo;
          </button>
        </div>
        {captionOpen && (
          <p className={styles.caption}>
            {item.label && <strong>{item.label}. </strong>}
            {item.caption}
          </p>
        )}
      </div>
    </div>
  );
}
