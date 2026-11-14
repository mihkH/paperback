import { useEffect, useRef } from 'react';
import { IconButton } from '../../components/ui/IconButton';
import { allBlocks, type Paper } from '../../lib/parsing/model';
import { useSettingsStore } from '../settings/settingsStore';
import styles from './PlayerBar.module.css';
import { resumeBlockFor, usePlayerStore } from './playerStore';
import { SpeedControl } from './SpeedControl';

const HINT =
  'Keep the screen on. The browser voice may stop when the phone locks. Add an OpenAI key in Settings for lock-screen playback.';

const icon = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true } as const;

function positionText(paper: Paper, blockId: string | null): string {
  if (!blockId) return 'Ready';
  const hit = allBlocks(paper).find(({ block }) => block.id === blockId);
  if (!hit) return 'Ready';
  const paragraphs = hit.section.blocks.filter((b) => b.kind === 'paragraph');
  const pos = paragraphs.findIndex((b) => b.id === blockId);
  return pos < 0 ? hit.section.heading : `${hit.section.heading} · ¶ ${pos + 1} of ${paragraphs.length}`;
}

export function PlayerBar({ paper }: { paper: Paper }) {
  const status = usePlayerStore((s) => s.status);
  const error = usePlayerStore((s) => s.error);
  const items = usePlayerStore((s) => s.items);
  const currentBlockId = usePlayerStore((s) => s.currentBlockId);
  const playerPaperId = usePlayerStore((s) => s.paperId);
  const act = usePlayerStore.getState;
  const engine = useSettingsStore((s) => s.engine);
  const hintDismissed = useSettingsStore((s) => s.browserHintDismissed);
  const ref = useRef<HTMLDivElement>(null);

  // Publish the real height so the page content and floating chip clear the bar.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => root.style.setProperty('--player-height', `${el.offsetHeight}px`);
    apply();
    if (typeof ResizeObserver === 'undefined') return () => root.style.removeProperty('--player-height');
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--player-height');
    };
  }, []);

  const mine = playerPaperId === paper.id;
  const active = mine && items.length > 0;
  const playing = mine && (status === 'playing' || status === 'loading');
  // Idle, or the player holds another paper: Play starts this paper from its resume point.
  const onPlay = () => {
    if (!mine || status === 'idle') act().playAll(paper, resumeBlockFor(paper));
    else act().toggle();
  };
  const position = active ? positionText(paper, currentBlockId) : 'Ready';
  const showHint = engine === 'browser' && status === 'playing' && !hintDismissed;
  const canSwitch = error && (error.code === 'auth' || error.code === 'quota');

  return (
    <div ref={ref} className={styles.dock}>
      <div role="region" aria-label="Player" className={styles.bar}>
        {error && (
          <div className={styles.notice} role="alert">
            <span>{error.message}</span>
            {canSwitch && (
              <button type="button" className={styles.link} onClick={() => act().switchToBrowserVoice()}>
                Use browser voice
              </button>
            )}
          </div>
        )}
        {showHint && (
          <div className={styles.notice}>
            <span>{HINT}</span>
            <button
              type="button"
              className={styles.link}
              onClick={() => useSettingsStore.getState().set({ browserHintDismissed: true })}
            >
              Dismiss
            </button>
          </div>
        )}
        <div className={styles.controls}>
          <button type="button" className={styles.play} aria-label={playing ? 'Pause' : 'Play'} onClick={onPlay}>
            <svg {...icon}>{playing ? <path d="M6 5h4v14H6zM14 5h4v14h-4z" /> : <path d="M8 5v14l11-7z" />}</svg>
          </button>
          <div className={styles.position}>
            <span className={styles.where}>{position}</span>
            <span className={styles.live} aria-live="polite">
              {playing ? 'Playing' : mine && status === 'paused' ? 'Paused' : ''}
            </span>
          </div>
          <IconButton aria-label="Previous paragraph" disabled={!mine} onClick={() => act().previous()}>
            <svg {...icon}>
              <path d="M6 6h2v12H6zM9.5 12 18 6v12z" />
            </svg>
          </IconButton>
          <IconButton aria-label="Next paragraph" disabled={!mine} onClick={() => act().next()}>
            <svg {...icon}>
              <path d="M16 6h2v12h-2zM6 18V6l8.5 6z" />
            </svg>
          </IconButton>
          <SpeedControl />
        </div>
      </div>
    </div>
  );
}
