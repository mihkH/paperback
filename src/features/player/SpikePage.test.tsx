import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SpikePage } from './SpikePage';

describe('SpikePage', () => {
  it('renders the key field, voice select and play button', () => {
    render(<SpikePage />);
    expect(screen.getByLabelText('OpenAI key (not saved)')).toHaveAttribute('type', 'password');
    expect(screen.getByLabelText('Voice')).toHaveValue('coral');
    expect(screen.getByRole('button', { name: 'Play 5 paragraphs' })).toBeDisabled();
    expect(screen.getByText(/Paragraph: –/)).toBeInTheDocument();
  });
});
