import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatPage } from '../pages/ChatPage.tsx';
import { ApiError } from '../services/api.ts';
import * as chatApi from '../services/chat.api.ts';

vi.mock('../services/chat.api.ts', () => ({
  askQuestion: vi.fn(),
}));

describe('ChatPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders empty conversation state initially', () => {
    render(<ChatPage />);
    expect(screen.getByText('Start a grounded Q&A')).toBeInTheDocument();
  });

  it('submits a question, shows loading state, renders answer, and highlights clicked citation source', async () => {
    let resolveChat!: (value: Awaited<ReturnType<typeof chatApi.askQuestion>>) => void;
    vi.mocked(chatApi.askQuestion).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveChat = resolve;
        }),
    );

    render(<ChatPage />);

    const textarea = screen.getByLabelText('Ask a question about your uploaded documents');
    fireEvent.change(textarea, { target: { value: 'How is the server started?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Searching documents and generating answer...')).toBeInTheDocument();

    resolveChat({
      question: 'How is the server started?',
      answer: 'The server starts via startServer() [1].',
      sources: [
        { sourceId: 1, filename: 'server.ts', chunkIndex: 0, startLine: 1, endLine: 21 },
      ],
      hasSufficientContext: true,
    });

    const citationButton = await screen.findByRole('button', {
      name: 'View source 1: server.ts',
    });
    expect(screen.getByText('server.ts')).toBeInTheDocument();
    expect(screen.getByText('Lines 1–21')).toBeInTheDocument();

    fireEvent.click(citationButton);
    expect(citationButton).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Source 1/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('displays API error messages and preserves the question on failure', async () => {
    vi.mocked(chatApi.askQuestion).mockRejectedValueOnce(
      new ApiError('Backend unavailable', 0, 'NETWORK_ERROR'),
    );

    render(<ChatPage />);

    const textarea = screen.getByLabelText('Ask a question about your uploaded documents');
    fireEvent.change(textarea, { target: { value: 'Explain RAG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Backend unavailable');
      expect(textarea).toHaveValue('Explain RAG');
    });
  });
});
