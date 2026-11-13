import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AccessCodeDialog } from './AccessCodeDialog';
import { useAccessStore } from './accessStore';

describe('AccessCodeDialog', () => {
  it('submits the typed code', async () => {
    const onSubmit = vi.fn();
    render(<AccessCodeDialog open onSubmit={onSubmit} onCancel={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'Access code' })).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Access code' }), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onSubmit).toHaveBeenCalledWith('abc');
  });

  it('disables Continue when empty and cancels', async () => {
    const onCancel = vi.fn();
    render(<AccessCodeDialog open onSubmit={() => {}} onCancel={onCancel} />);
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('renders nothing when closed', () => {
    render(<AccessCodeDialog open={false} onSubmit={() => {}} onCancel={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('useAccessStore', () => {
  it('trims, persists as a plain string, and clears', () => {
    useAccessStore.getState().setCode('  xyz ');
    expect(useAccessStore.getState().code).toBe('xyz');
    expect(localStorage.getItem('pb:v1:accessCode')).toBe('"xyz"');
    useAccessStore.getState().clear();
    expect(useAccessStore.getState().code).toBeNull();
    expect(localStorage.getItem('pb:v1:accessCode')).toBeNull();
  });
});
