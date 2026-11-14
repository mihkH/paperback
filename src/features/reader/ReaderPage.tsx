import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Spinner } from '../../components/ui/Spinner';
import { BackToLibrary, TopBar, topBarStyles } from '../../components/ui/TopBar';
import { ContentsIcon } from '../../components/ui/icons';
import { allBlocks, type Block } from '../../lib/parsing/model';
import { MediaViewer } from '../viewer/MediaViewer';
import { useLibraryStore } from '../library/libraryStore';
import { PlayerBar } from '../player/PlayerBar';
import { usePlayerStore } from '../player/playerStore';
import { BackToCurrentChip } from './BackToCurrentChip';
import { CompletenessBanner } from './CompletenessBanner';
import { ContentsSheet } from './ContentsSheet';
import { PaperHeader } from './PaperHeader';
import styles from './ReaderPage.module.css';
import { ResumePrompt } from './ResumePrompt';
import { SectionView } from './SectionView';
import { useFollowCurrent } from './useFollowCurrent';
import { usePaper } from './usePaper';
import { useProgressStore } from './progressStore';

export function ReaderPage() {
  const { paperId } = useParams();
  const { paper, loading } = usePaper(paperId);
  const touch = useLibraryStore((s) => s.touch);
  const progress = useProgressStore((s) => (paperId ? s.byPaper[paperId] : undefined));
  const playAll = usePlayerStore((s) => s.playAll);
  const playBlock = usePlayerStore((s) => s.playBlock);
  const playerPaperId = usePlayerStore((s) => s.paperId);
  const playerBlockId = usePlayerStore((s) => s.currentBlockId);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const resumeDismissed = dismissedFor === paperId;
  const [openMediaId, setOpenMediaId] = useState<string | null>(null);
  const mediaItems = useMemo(
    () =>
      paper
        ? allBlocks(paper)
            .map(({ block }) => block)
            .filter((b): b is Extract<Block, { kind: 'figure' | 'table' }> => b.kind === 'figure' || b.kind === 'table')
        : [],
    [paper],
  );
  const mediaStart = openMediaId ? mediaItems.findIndex((b) => b.id === openMediaId) : -1;
  const closeMedia = useCallback(() => setOpenMediaId(null), []);

  const currentBlockId = paper && playerPaperId === paper.id ? playerBlockId : null;
  const { away, backToCurrent } = useFollowCurrent(currentBlockId);

  useEffect(() => {
    if (paperId) touch(paperId);
  }, [paperId, touch]);

  const resume = useMemo(() => {
    if (!paper || !progress) return null;
    const hit = allBlocks(paper).find(({ block }) => block.id === progress.blockId);
    if (!hit) return null;
    const paragraphs = hit.section.blocks.filter((b) => b.kind === 'paragraph');
    const pos = paragraphs.findIndex((b) => b.id === progress.blockId);
    return { blockId: progress.blockId, section: hit.section, paragraph: pos >= 0 ? pos + 1 : undefined };
  }, [paper, progress]);

  // Progress pointing at a block that no longer exists is dropped silently.
  useEffect(() => {
    if (paper && progress && !resume) useProgressStore.getState().clear(paper.id);
  }, [paper, progress, resume]);

  if (loading) {
    return (
      <>
        <TopBar leading={<BackToLibrary />} />
        <div className={styles.status}>
          <Spinner />
        </div>
      </>
    );
  }
  if (!paper) {
    return (
      <>
        <TopBar leading={<BackToLibrary />} />
        <div className={styles.status}>
          <p>This paper isn&apos;t in your library any more.</p>
        </div>
      </>
    );
  }

  const scrollTo = (id: string, block: ScrollLogicalPosition) => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    document.getElementById(id)?.scrollIntoView({ block, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <div className={styles.page}>
      <TopBar
        leading={<BackToLibrary />}
        title={paper.title}
        trailing={
          <button
            type="button"
            className={`${topBarStyles.action} ${topBarStyles.chip} ${topBarStyles.collapsible}`}
            onClick={() => setContentsOpen(true)}
          >
            <ContentsIcon size={18} />
            <span>Contents</span>
          </button>
        }
      />
      <PaperHeader paper={paper} />
      <CompletenessBanner completeness={paper.completeness} />
      {resume && !resumeDismissed && (
        <ResumePrompt
          section={resume.section}
          paragraph={resume.paragraph}
          onContinue={() => {
            setDismissedFor(paper.id);
            scrollTo(resume.blockId, 'center');
            playAll(paper, resume.blockId);
          }}
          onStartOver={() => {
            setDismissedFor(paper.id);
            useProgressStore.getState().clear(paper.id);
          }}
        />
      )}
      {paper.sections.map((section) => (
        <SectionView
          key={section.id}
          section={section}
          paper={paper}
          currentBlockId={currentBlockId}
          onPlayBlock={(blockId) => playBlock(paper, blockId)}
          onPlayFrom={(blockId) => playAll(paper, blockId)}
          onOpenMedia={setOpenMediaId}
        />
      ))}
      {mediaStart >= 0 && <MediaViewer items={mediaItems} startIndex={mediaStart} onClose={closeMedia} />}
      <PlayerBar paper={paper} />
      {away && <BackToCurrentChip onClick={backToCurrent} />}
      {contentsOpen && (
        <ContentsSheet
          sections={paper.sections}
          onClose={() => setContentsOpen(false)}
          onSelect={(id) => {
            setContentsOpen(false);
            scrollTo(id, 'start');
          }}
        />
      )}
    </div>
  );
}
