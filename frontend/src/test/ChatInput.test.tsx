import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChatInput } from '../components/chat/ChatInput.tsx';

describe('ChatInput', () => {
  it('submits on Enter and clears input when submission succeeds', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(<ChatInput isLoading={false} onSubmit={onSubmit} />);

    const textarea = screen.getByLabelText('Ask a question about your uploaded documents');
    fireEvent.change(textarea, { target: { value: 'How does auth work?' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('How does auth work?');
      expect(textarea).toHaveValue('');
    });
  });

  it('preserves input when submission fails', async () => {
    const onSubmit = vi.fn().mockResolvedValue(false);
    render(<ChatInput isLoading={false} onSubmit={onSubmit} />);

    const textarea = screen.getByLabelText('Ask a question about your uploaded documents');
    fireEvent.change(textarea, { target: { value: 'Retry me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('Retry me');
      expect(textarea).toHaveValue('Retry me');
    });
  });

  it('does not submit on Shift+Enter', () => {
    const onSubmit = vi.fn();
    render(<ChatInput isLoading={false} onSubmit={onSubmit} />);

    const textarea = screen.getByLabelText('Ask a question about your uploaded documents');
    fireEvent.change(textarea, { target: { value: 'line 1' } });
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: true });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('prevents empty or whitespace-only submission', () => {
    const onSubmit = vi.fn();
    render(<ChatInput isLoading={false} onSubmit={onSubmit} />);

    const sendButton = screen.getByRole('button', { name: 'Send' });
    expect(sendButton).toBeDisabled();

    const textarea = screen.getByLabelText('Ask a question about your uploaded documents');
    fireEvent.change(textarea, { target: { value: '   ' } });
    expect(sendButton).toBeDisabled();
    fireEvent.keyDown(textarea, { key: 'Enter', shiftKey: false });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disables textarea and submit button while loading', () => {
    render(<ChatInput isLoading={true} onSubmit={vi.fn()} />);

    expect(
      screen.getByLabelText('Ask a question about your uploaded documents'),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Sending...' })).toBeDisabled();
  });
});
