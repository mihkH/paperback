import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { AppRoutes } from './routes';

describe('AppRoutes', () => {
  it('renders the header and library at /', () => {
    render(<MemoryRouter initialEntries={['/']}><AppRoutes /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Paperback' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('heading', { name: 'Library' })).toBeInTheDocument();
  });
  it('renders settings page at /settings', () => {
    render(<MemoryRouter initialEntries={['/settings']}><AppRoutes /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });
});
