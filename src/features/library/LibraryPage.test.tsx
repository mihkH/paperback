import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Paper, LibraryEntry } from '../../lib/parsing/model';
import { ImportError } from '../import/importErrors';
import { useAccessStore } from '../access/accessStore';
import { useLibraryStore } from './libraryStore';
import { LibraryPage } from './LibraryPage';
import { formatRelativeTime } from '../../lib/format';

type ImportMock = {
  run: ReturnType<typeof vi.fn>;
  stage: string | null;
  error: ImportError | null;
  existing: Paper | null;
  reset: ReturnType<typeof vi.fn>;
};
let importMock: ImportMock;
vi.mock('../import/useImport', () => ({ useImport: () => importMock }));

const entry = (id: string, over: Partial<LibraryEntry> = {}): LibraryEntry => ({
  id,
  title: `Paper ${id}`,
  origin: 'url',
  sourceType: 'html',
  completeness: 'full',
  url: `https://www.example.org/${id}`,
  importedAt: '2026-11-01T00:00:00.000Z',
  lastOpenedAt: '2026-11-01T00:00:00.000Z',
  progressPct: 40,
  ...over,
});

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<LibraryPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  importMock = { run: vi.fn().mockResolvedValue(null), stage: null, error: null, existing: null, reset: vi.fn() };
  useLibraryStore.setState({ entries: [] });
  useAccessStore.setState({ code: null });
});

describe('LibraryPage', () => {
  it('shows the empty state', () => {
    renderPage();
    expect(screen.getByText('No papers yet. Paste a link to a paper or upload a PDF.')).toBeInTheDocument();
  });

  it('adds a link and navigates to the reader on success', async () => {
    importMock.run.mockResolvedValue({ id: 'abc' } as Paper);
    renderPage();
    await userEvent.type(screen.getByLabelText('Paper link'), ' https://example.org/p ');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(importMock.run).toHaveBeenCalledWith({ url: 'https://example.org/p' });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/read/abc'));
  });

  it('prepends https:// to a bare www or doi.org address', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Paper link'), 'doi.org/10.1/x');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(importMock.run).toHaveBeenCalledWith({ url: 'https://doi.org/10.1/x' });
  });

  it('rejects something that is not a web link without calling run', async () => {
    renderPage();
    await userEvent.type(screen.getByLabelText('Paper link'), 'not a link');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(
      screen.getByText("That doesn't look like a web link. Paste the full address starting with https://"),
    ).toBeInTheDocument();
    expect(importMock.run).not.toHaveBeenCalled();
  });

  it('shows the blocked message and the upload button opens the file input', async () => {
    importMock.error = new ImportError('blocked');
    const { container } = renderPage();
    expect(screen.getByText(/This site blocked automated access/)).toBeInTheDocument();
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    await userEvent.click(screen.getByRole('button', { name: 'Upload the PDF instead' }));
    expect(click).toHaveBeenCalled();
  });

  it('asks for an access code then retries once', async () => {
    importMock.run.mockImplementation(async () => {
      if (importMock.run.mock.calls.length === 1) importMock.error = new ImportError('needs_code');
      return null;
    });
    const { rerender } = renderPage();
    await userEvent.type(screen.getByLabelText('Paper link'), 'https://example.org/p');
    await userEvent.click(screen.getByRole('button', { name: 'Add' }));
    // hook state change re-renders the page
    rerender(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<LibraryPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.type(await screen.findByRole('textbox', { name: 'Access code' }), 'sesame');
    importMock.error = null;
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(useAccessStore.getState().code).toBe('sesame');
    await waitFor(() => expect(importMock.run).toHaveBeenCalledTimes(2));
    expect(importMock.run.mock.calls[1][0]).toEqual({ url: 'https://example.org/p' });
  });

  it('offers Open and Import again for an existing paper', async () => {
    importMock.existing = { id: 'e1', title: 'T' } as Paper;
    importMock.run.mockResolvedValue(null);
    renderPage();
    expect(screen.getByText('Already in your library')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/read/e1');
  });

  it('re-imports with force', async () => {
    importMock.existing = { id: 'e1', title: 'T', origin: 'url', url: 'https://example.org/e1' } as Paper;
    renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Import again' }));
    expect(importMock.run).toHaveBeenCalledWith({ url: 'https://example.org/e1' }, true);
  });

  it('imports a dropped PDF and ignores other files', async () => {
    const { container } = renderPage();
    const pdf = new File(['x'], 'a.pdf', { type: 'application/pdf' });
    const txt = new File(['x'], 'a.txt', { type: 'text/plain' });
    fireEvent.drop(container.firstChild as Element, { dataTransfer: { files: [txt] } });
    expect(screen.getByText('Only PDF files can be uploaded.')).toBeInTheDocument();
    expect(importMock.run).not.toHaveBeenCalled();
    fireEvent.drop(container.firstChild as Element, { dataTransfer: { files: [txt, pdf] } });
    expect(importMock.run).toHaveBeenCalledWith({ file: pdf });
  });

  describe('list', () => {
    beforeEach(() => {
      useLibraryStore.setState({
        entries: [
          entry('a'),
          entry('b', { completeness: 'abstract-only', origin: 'upload', fileName: 'b.pdf' }),
          entry('c', { completeness: 'partial' }),
        ],
      });
    });

    it('shows title, source, badge and links to the reader', () => {
      renderPage();
      expect(screen.getByRole('link', { name: /Paper a/ })).toHaveAttribute('href', '/read/a');
      expect(screen.getAllByText('example.org').length).toBeGreaterThan(0);
      expect(screen.getByText('b.pdf')).toBeInTheDocument();
      expect(screen.getAllByText('Abstract only')).toHaveLength(1);
      expect(screen.getAllByText('Partial')).toHaveLength(1);
      expect(screen.getByRole('link', { name: /Paper c/ })).toHaveTextContent('Partial');
    });

    it('removes after confirming and keeps on cancel', async () => {
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: 'More options for Paper a' }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
      const dialog = screen.getByRole('alertdialog');
      expect(within(dialog).getByText('Remove "Paper a" and its reading position from this device?')).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(screen.getByText('Paper a')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'More options for Paper a' }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Remove' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }));
      await waitFor(() => expect(screen.queryByText('Paper a')).toBeNull());
      expect(screen.getByText('Paper b')).toBeInTheDocument();
      expect(await screen.findByText('Removed')).toBeInTheDocument();
    });

    it('clears all after confirming', async () => {
      renderPage();
      await userEvent.click(screen.getByRole('button', { name: 'Clear all' }));
      expect(screen.getByText('Remove all papers and reading positions from this device?')).toBeInTheDocument();
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove' }));
      await waitFor(() => expect(screen.getByText(/No papers yet/)).toBeInTheDocument());
    });
  });
});

describe('formatRelativeTime', () => {
  const now = new Date('2026-11-14T12:00:00Z');
  it('formats across units', () => {
    expect(formatRelativeTime('2026-11-14T11:59:30Z', now)).toBe('30 seconds ago');
    expect(formatRelativeTime('2026-11-14T11:15:00Z', now)).toBe('45 minutes ago');
    expect(formatRelativeTime('2026-11-14T09:00:00Z', now)).toBe('3 hours ago');
    expect(formatRelativeTime('2026-11-13T12:00:00Z', now)).toBe('yesterday');
    expect(formatRelativeTime('2026-11-04T12:00:00Z', now)).toBe('10 days ago');
    expect(formatRelativeTime('2025-11-14T12:00:00Z', now)).toBe('last year');
  });
});
