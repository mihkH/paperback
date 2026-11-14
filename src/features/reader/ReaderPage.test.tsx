import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryEntry, Paper } from '../../lib/parsing/model';
import { savePaper } from '../../lib/storage/papers';
import { useLibraryStore } from '../library/libraryStore';
import { usePlayerStore } from '../player/playerStore';
import { useProgressStore } from './progressStore';
import { ReaderPage } from './ReaderPage';

const para = (id: string, text: string) => ({ kind: 'paragraph' as const, id, text });

const makePaper = (over: Partial<Paper> = {}): Paper => ({
  id: 'p1',
  origin: 'url',
  url: 'https://example.org/paper',
  sourceType: 'html',
  title: 'A Fine Paper',
  authors: ['Ada Lovelace', 'Alan Turing'],
  completeness: 'full',
  sections: [
    {
      id: 's1',
      heading: 'Introduction',
      level: 1,
      blocks: [para('s1-b0', 'First paragraph text.'), para('s1-b1', 'Second paragraph text.')],
      children: [
        {
          id: 's1-1',
          heading: 'Background',
          level: 2,
          blocks: [para('s1-1-b0', 'Nested paragraph text.')],
        },
      ],
    },
    {
      id: 's2',
      heading: 'Methods',
      level: 1,
      blocks: [
        { kind: 'figure', id: 's2-b0', label: 'Figure 1', caption: 'A lonely figure.', image: { type: 'blob', key: 'img:p1:s2-b0' } },
        { kind: 'table', id: 's2-b1', label: 'Table 1', caption: 'Some numbers.', html: '<table><tr><td>42</td></tr></table>' },
        para('s2-b2', 'Methods paragraph text.'),
      ],
    },
  ],
  importedAt: '2026-11-01T00:00:00.000Z',
  lastOpenedAt: '2026-11-01T00:00:00.000Z',
  ...over,
});

const entry = (id: string): LibraryEntry => ({
  id,
  title: 'A Fine Paper',
  origin: 'url',
  sourceType: 'html',
  completeness: 'full',
  importedAt: '2026-11-01T00:00:00.000Z',
  lastOpenedAt: '2026-11-01T00:00:00.000Z',
  progressPct: 0,
});

const playAll = vi.fn();
const playBlock = vi.fn();

async function renderReader(paper: Paper | null = makePaper(), id = 'p1') {
  if (paper) await savePaper(paper);
  render(
    <MemoryRouter initialEntries={[`/read/${id}`]}>
      <Routes>
        <Route path="/" element={<div>Library home</div>} />
        <Route path="/read/:paperId" element={<ReaderPage />} />
      </Routes>
    </MemoryRouter>,
  );
  return paper;
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  playAll.mockReset();
  playBlock.mockReset();
  usePlayerStore.setState({ playAll, playBlock, currentBlockId: null, paperId: null, status: 'idle' });
  useProgressStore.setState({ byPaper: {} });
  useLibraryStore.setState({ entries: [entry('p1')] });
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fake'), revokeObjectURL: vi.fn() }));
});

describe('ReaderPage', () => {
  it('renders the title, nested section headings and paragraphs', async () => {
    await renderReader();
    expect(await screen.findByRole('heading', { level: 1, name: 'A Fine Paper' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Introduction' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Background' })).toBeInTheDocument();
    expect(screen.getByText('First paragraph text.')).toBeInTheDocument();
    expect(screen.getByText('Nested paragraph text.')).toBeInTheDocument();
    expect(screen.queryByText(/Only the abstract was available/)).not.toBeInTheDocument();
  });

  it('shows the abstract-only banner with a link home', async () => {
    await renderReader(makePaper({ completeness: 'abstract-only' }));
    expect(
      await screen.findByText('Only the abstract was available. Upload the PDF to get the full paper.'),
    ).toBeInTheDocument();
    expect(within(screen.getByRole('note')).getByRole('link')).toHaveAttribute('href', '/');
  });

  it('shows the partial banner with a link home', async () => {
    await renderReader(makePaper({ completeness: 'partial' }));
    expect(
      await screen.findByText('Parts of this paper may be missing. Upload the PDF for the complete text.'),
    ).toBeInTheDocument();
    expect(within(screen.getByRole('note')).getByRole('link')).toHaveAttribute('href', '/');
  });

  it('shows no completeness banner for a full paper', async () => {
    await renderReader();
    await screen.findByRole('heading', { level: 1, name: 'A Fine Paper' });
    expect(screen.queryByText(/Parts of this paper may be missing/)).not.toBeInTheDocument();
  });

  it('shows a message with a link back when the paper is missing', async () => {
    await renderReader(null, 'nope');
    expect(await screen.findByText("This paper isn't in your library any more.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/');
  });

  it('shows the Library back link while the paper is loading', async () => {
    await renderReader();
    // The first render is the loading state: the paper is still being read from storage.
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/');
    await screen.findByRole('heading', { level: 1 });
  });

  it('shows a Library back link and the paper title in the bar', async () => {
    await renderReader();
    await screen.findByRole('heading', { level: 1, name: 'A Fine Paper' });
    const back = screen.getByRole('link', { name: 'Library' });
    expect(back).toHaveAttribute('href', '/');
    const bar = back.closest('header') as HTMLElement;
    expect(within(bar).getByText('A Fine Paper')).toBeInTheDocument();
    expect(within(bar).getByRole('button', { name: 'Contents' })).toBeInTheDocument();
  });

  it('has no separate Play all button', async () => {
    await renderReader();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Play all' })).not.toBeInTheDocument();
  });

  it('touches the library entry on open', async () => {
    const touch = vi.spyOn(useLibraryStore.getState(), 'touch');
    useLibraryStore.setState({ touch });
    await renderReader();
    await screen.findByRole('heading', { level: 1 });
    expect(touch).toHaveBeenCalledWith('p1');
  });

  it('plays a single paragraph', async () => {
    const paper = await renderReader();
    await screen.findByRole('heading', { level: 1 });
    const buttons = screen.getAllByRole('button', { name: 'Play this paragraph' });
    await userEvent.click(buttons[1]);
    expect(playBlock).toHaveBeenCalledWith(paper, 's1-b1');
  });

  it('plays from a section heading and plays the whole paper from the player', async () => {
    const paper = await renderReader();
    await screen.findByRole('heading', { level: 1 });
    const from = screen.getAllByRole('button', { name: 'Play from here' });
    await userEvent.click(from[2]); // Methods
    expect(playAll).toHaveBeenLastCalledWith(paper, 's2-b2');
    await userEvent.click(within(screen.getByRole('region', { name: 'Player' })).getByRole('button', { name: 'Play' }));
    expect(playAll).toHaveBeenLastCalledWith(paper, undefined);
  });

  it('offers to continue from saved progress', async () => {
    useProgressStore.getState().set('p1', 's1-b1');
    const paper = await renderReader();
    expect(await screen.findByText('Continue from Introduction ¶2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(playAll).toHaveBeenCalledWith(paper, 's1-b1');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.queryByText(/Continue from/)).not.toBeInTheDocument();
  });

  it('Play resumes from saved progress', async () => {
    useProgressStore.getState().set('p1', 's1-b1');
    const paper = await renderReader();
    await screen.findByText('Continue from Introduction ¶2');
    await userEvent.click(within(screen.getByRole('region', { name: 'Player' })).getByRole('button', { name: 'Play' }));
    expect(playAll).toHaveBeenCalledWith(paper, 's1-b1');
  });

  it('Start over clears progress and hides the prompt', async () => {
    useProgressStore.getState().set('p1', 's1-b1');
    await renderReader();
    await screen.findByText('Continue from Introduction ¶2');
    await userEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(useProgressStore.getState().get('p1')).toBeUndefined();
    expect(screen.queryByText(/Continue from/)).not.toBeInTheDocument();
  });

  it('drops stale progress silently', async () => {
    useProgressStore.getState().set('p1', 's9-b9');
    await renderReader();
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByText(/Continue from/)).not.toBeInTheDocument();
    await waitFor(() => expect(useProgressStore.getState().get('p1')).toBeUndefined());
  });

  it('marks the current paragraph', async () => {
    await renderReader();
    await screen.findByRole('heading', { level: 1 });
    act(() => usePlayerStore.setState({ paperId: 'p1', currentBlockId: 's1-b0' }));
    expect(document.getElementById('s1-b0')).toHaveAttribute('data-current');
    expect(document.getElementById('s1-b1')).not.toHaveAttribute('data-current');
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  });

  it('does not auto-scroll right after a manual scroll, and offers a way back', async () => {
    await renderReader();
    await screen.findByRole('heading', { level: 1 });
    act(() => {
      window.dispatchEvent(new Event('wheel'));
    });
    act(() => usePlayerStore.setState({ paperId: 'p1', currentBlockId: 's1-b1' }));
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Back to current' }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Back to current' })).not.toBeInTheDocument();
  });

  it('opens the contents sheet and scrolls to a section', async () => {
    await renderReader();
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Contents' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Methods' }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a placeholder for a missing image and still shows captions', async () => {
    await renderReader();
    expect(await screen.findByText('Image not available')).toBeInTheDocument();
    expect(screen.getByText(/A lonely figure\./)).toBeInTheDocument();
    expect(screen.getByText(/Some numbers\./)).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('only links to the original over http(s)', async () => {
    await renderReader(makePaper({ url: 'javascript:alert(1)' }));
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('link', { name: /original/i })).not.toBeInTheDocument();
  });

  it('links to the original paper safely', async () => {
    await renderReader();
    const link = await screen.findByRole('link', { name: /original/i });
    expect(link).toHaveAttribute('href', 'https://example.org/paper');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
