import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccessStore } from '../access/accessStore';
import { MediaViewer } from './MediaViewer';
import type { Block } from '../../lib/parsing/model';

const fetchImageObjectUrl = vi.fn();
vi.mock('../../lib/net/fetchClient', () => ({
  fetchImageObjectUrl: (...args: unknown[]) => fetchImageObjectUrl(...args),
}));

type Item = Extract<Block, { kind: 'figure' | 'table' }>;

const items: Item[] = [
  { kind: 'figure', id: 'f1', label: 'Figure 1', caption: 'First caption', image: { type: 'remote', url: 'https://x.test/1.png' } },
  { kind: 'figure', id: 'f2', label: 'Figure 2', caption: 'Second caption', image: { type: 'remote', url: 'https://x.test/2.png' } },
  { kind: 'figure', id: 'f3', label: 'Figure 3', caption: 'Third caption', image: { type: 'remote', url: 'https://x.test/3.png' } },
];

beforeEach(() => {
  fetchImageObjectUrl.mockReset();
  useAccessStore.setState({ code: 'abc' });
  document.body.style.overflow = '';
});

describe('MediaViewer', () => {
  it('opens at the start index and steps with Next', async () => {
    render(<MediaViewer items={items} startIndex={1} onClose={() => {}} />);
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(screen.getByText(/Second caption/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next figure' }));
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next figure' })).toBeDisabled();
    expect(screen.getByText(/Third caption/)).toBeInTheDocument();
  });

  it('disables Previous at the start', () => {
    render(<MediaViewer items={items} startIndex={0} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: 'Previous figure' })).toBeDisabled();
  });

  it('closes on Escape and on the Close button', async () => {
    const onClose = vi.fn();
    render(<MediaViewer items={items} startIndex={0} onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('focuses Close on open, locks body scroll, and restores both on unmount', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = render(<MediaViewer items={items} startIndex={0} onClose={() => {}} />);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('retries a failed remote image once through the proxy', async () => {
    fetchImageObjectUrl.mockResolvedValue('blob:retry');
    render(<MediaViewer items={items} startIndex={0} onClose={() => {}} />);
    const img = screen.getByAltText(/First caption/);
    fireEvent.error(img);
    await waitFor(() => expect(screen.getByAltText(/First caption/)).toHaveAttribute('src', 'blob:retry'));
    expect(fetchImageObjectUrl).toHaveBeenCalledTimes(1);
    expect(fetchImageObjectUrl).toHaveBeenCalledWith('https://x.test/1.png', 'abc');
  });

  it('shows a failure message with a link to the original when the retry fails', async () => {
    fetchImageObjectUrl.mockRejectedValue(new Error('nope'));
    render(<MediaViewer items={items} startIndex={0} onClose={() => {}} />);
    fireEvent.error(screen.getByAltText(/First caption/));
    expect(await screen.findByText("Image couldn't be loaded")).toBeInTheDocument();
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', 'https://x.test/1.png');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('does not retry without an access code', async () => {
    useAccessStore.setState({ code: null });
    render(<MediaViewer items={items} startIndex={0} onClose={() => {}} />);
    fireEvent.error(screen.getByAltText(/First caption/));
    expect(await screen.findByText("Image couldn't be loaded")).toBeInTheDocument();
    expect(fetchImageObjectUrl).not.toHaveBeenCalled();
  });

  it('renders a table item as a table inside the dialog', () => {
    const table: Item = { kind: 'table', id: 't1', label: 'Table 1', caption: 'Results', html: '<table><tr><td>42</td></tr></table>' };
    render(<MediaViewer items={[table]} startIndex={0} onClose={() => {}} />);
    expect(screen.getByRole('dialog').querySelector('table')).not.toBeNull();
    expect(screen.getByText('42')).toBeInTheDocument();
  });

  it('shows "Image not available" for a missing blob, keeping the caption', async () => {
    const fig: Item = { kind: 'figure', id: 'f9', caption: 'Lost one', image: { type: 'blob', key: 'img:p:f9' } };
    render(<MediaViewer items={[fig]} startIndex={0} onClose={() => {}} />);
    expect(await screen.findByText('Image not available')).toBeInTheDocument();
    expect(screen.getByText(/Lost one/)).toBeInTheDocument();
  });

  it('toggles the caption', async () => {
    render(<MediaViewer items={items} startIndex={0} onClose={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: 'Hide caption' }));
    expect(screen.queryByText(/First caption/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Show caption' })).toBeInTheDocument();
  });
});
