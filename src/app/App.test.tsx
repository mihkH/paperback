import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { AppRoutes } from './routes';

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );
}

describe('AppRoutes', () => {
  it('renders the library bar with a labelled Settings link at /', () => {
    renderAt('/');
    expect(screen.getByRole('link', { name: 'Paperback' })).toHaveAttribute('href', '/');
    const settings = screen.getByRole('link', { name: 'Settings' });
    expect(settings).toHaveAttribute('href', '/settings');
    expect(settings).toHaveTextContent('Settings');
    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
  });

  it('renders settings with a Library back link at /settings', () => {
    renderAt('/settings');
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  });

  it('leaves the reader to render its own bar', () => {
    renderAt('/read/missing');
    expect(screen.queryByRole('link', { name: 'Paperback' })).not.toBeInTheDocument();
  });

  it('lazy-loads the playback spike at /dev/spike in dev', async () => {
    renderAt('/dev/spike');
    expect(await screen.findByRole('heading', { name: 'Playback spike' })).toBeInTheDocument();
  });
});
