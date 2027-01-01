import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchPage } from '../pages/SearchPage.tsx';
import { ApiError } from '../services/api.ts';
import * as searchApi from '../services/search.api.ts';

vi.mock('../services/search.api.ts', () => ({
  searchDocuments: vi.fn(),
}));

describe('SearchPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders initial empty state', () => {
    render(<SearchPage />);
    expect(screen.getByText('Search your indexed codebase')).toBeInTheDocument();
  });

  it('shows loading state and renders ranked results on success', async () => {
    let resolveSearch!: (value: Awaited<ReturnType<typeof searchApi.searchDocuments>>) => void;
    vi.mocked(searchApi.searchDocuments).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSearch = resolve;
        }),
    );

    render(<SearchPage />);

    const input = screen.getByLabelText('Search indexed documents');
    fireEvent.change(input, { target: { value: 'server startup' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('Searching indexed document chunks...')).toBeInTheDocument();

    resolveSearch({
      query: 'server startup',
      totalFound: 1,
      results: [
        {
          chunkId: 'doc-1:chunk:0',
          documentId: 'doc-1',
          filename: 'server.ts',
          chunkIndex: 0,
          startLine: 1,
          endLine: 21,
          distance: 0.2826,
          similarity: 0.7174,
          content: 'startServer();',
        },
      ],
    });

    expect(await screen.findByText('server.ts')).toBeInTheDocument();
    expect(screen.getByText('Similarity: 0.7174')).toBeInTheDocument();
    expect(screen.getByText(/cosine similarity score, not confidence/i)).toBeInTheDocument();
  });

  it('renders empty results message when no chunks match', async () => {
    vi.mocked(searchApi.searchDocuments).mockResolvedValueOnce({
      query: 'blockchain consensus',
      totalFound: 0,
      results: [],
    });

    render(<SearchPage />);

    fireEvent.change(screen.getByLabelText('Search indexed documents'), {
      target: { value: 'blockchain consensus' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('No matching chunks found')).toBeInTheDocument();
  });

  it('renders error alert when search fails', async () => {
    vi.mocked(searchApi.searchDocuments).mockRejectedValueOnce(
      new ApiError('Backend unreachable', 0, 'NETWORK_ERROR'),
    );

    render(<SearchPage />);

    fireEvent.change(screen.getByLabelText('Search indexed documents'), {
      target: { value: 'auth' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Backend unreachable');
    });
  });
});
