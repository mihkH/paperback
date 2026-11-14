import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { BackToLibrary, TopBar } from './TopBar';

describe('TopBar', () => {
  it('renders its leading, title and trailing slots', () => {
    render(<TopBar leading={<span>Lead</span>} title="A title" trailing={<span>Trail</span>} />);
    expect(screen.getByText('Lead')).toBeInTheDocument();
    expect(screen.getByText('A title')).toBeInTheDocument();
    expect(screen.getByText('Trail')).toBeInTheDocument();
  });

  it('does not render its title as a heading', () => {
    render(<TopBar leading={null} title="A title" />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('BackToLibrary links home with a visible label', () => {
    render(
      <MemoryRouter>
        <BackToLibrary />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Library' });
    expect(link).toHaveAttribute('href', '/');
    expect(link).toHaveTextContent('Library');
  });
});
