import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App.tsx';

function mockHealthyFetch() {
  return vi.fn().mockImplementation(async (url: string) => {
    const target = String(url);

    if (target.includes('/api/documents')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          status: 'ok',
          count: 0,
          documents: [],
        }),
      };
    }

    if (target.includes('/api/chat')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          question: 'How does auth work?',
          answer: 'Auth uses bearer tokens [1].',
          hasSufficientContext: true,
          sources: [
            {
              sourceId: 1,
              filename: 'auth.ts',
              chunkIndex: 0,
              startLine: 1,
              endLine: 10,
            },
          ],
        }),
      };
    }

    if (target.includes('/api/search')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          query: 'bearer token',
          totalFound: 1,
          results: [
            {
              chunkId: 'doc-1:chunk:0',
              documentId: 'doc-1',
              filename: 'auth.ts',
              chunkIndex: 0,
              startLine: 1,
              endLine: 10,
              content: 'export function verifyToken() {}',
              distance: 0.1,
              similarity: 0.9,
            },
          ],
        }),
      };
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({
        status: 'ok',
        message: 'DevDocs AI backend is running',
      }),
    };
  });
}

describe('App shell and navigation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders branding, navigation items, default Chat view, and Connected backend status', async () => {
    const fetchMock = mockHealthyFetch();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(screen.getByRole('heading', { name: 'DevDocs AI' })).toBeInTheDocument();
    expect(screen.getByText('RAG-Powered Developer Assistant')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Chat' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Semantic Search' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Documents' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Chat' })).toBeInTheDocument();
    expect(
      screen.getByText('Ask questions about your codebase and documentation.'),
    ).toBeInTheDocument();

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('DevDocs AI backend is running')).toBeInTheDocument();

    const healthCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/health'),
    );
    expect(healthCalls).toHaveLength(1);
  });

  it('switches active navigation without re-fetching backend health and hides inactive tabs', async () => {
    const fetchMock = mockHealthyFetch();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await screen.findByText('Connected');

    fireEvent.click(screen.getByRole('button', { name: 'Semantic Search' }));
    expect(screen.getByRole('button', { name: 'Semantic Search' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: 'Semantic Search' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Chat' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    expect(screen.getByRole('button', { name: 'Documents' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('heading', { name: 'Documents' })).toBeInTheDocument();
    expect(
      screen.getByText('Upload and manage your project documentation stored in ChromaDB.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('No documents indexed yet')).toBeInTheDocument();

    const healthCalls = fetchMock.mock.calls.filter(([url]) =>
      String(url).includes('/api/health'),
    );
    expect(healthCalls).toHaveLength(1);
  });

  it('preserves chat and semantic search state across tab switches', async () => {
    const fetchMock = mockHealthyFetch();
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);
    await screen.findByText('Connected');

    // Submit a chat message
    fireEvent.change(screen.getByLabelText('Ask a question about your uploaded documents'), {
      target: { value: 'How does auth work?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('How does auth work?')).toBeInTheDocument();
    expect(await screen.findByText(/Auth uses bearer tokens/)).toBeInTheDocument();

    // Switch to Semantic Search and execute a search
    fireEvent.click(screen.getByRole('button', { name: 'Semantic Search' }));
    fireEvent.change(screen.getByLabelText('Search indexed documents'), {
      target: { value: 'bearer token' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('export function verifyToken() {}')).toBeInTheDocument();

    // Switch to Documents and back to Chat
    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    expect(screen.getByRole('heading', { name: 'Documents' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    expect(screen.getByText('How does auth work?')).toBeInTheDocument();
    expect(screen.getByText(/Auth uses bearer tokens/)).toBeInTheDocument();

    // Switch back to Semantic Search and verify results are still present
    fireEvent.click(screen.getByRole('button', { name: 'Semantic Search' }));
    expect(screen.getByText('export function verifyToken() {}')).toBeInTheDocument();
  });

  it('shows Disconnected status gracefully and allows retrying backend health check', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (String(url).includes('/api/documents')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: 'ok', count: 0, documents: [] }),
        };
      }
      throw new Error('Network unavailable');
    });
    fetchMock.mockImplementationOnce(async (url: string) => {
      if (String(url).includes('/api/documents')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: 'ok', count: 0, documents: [] }),
        };
      }
      throw new Error('Network unavailable');
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
    expect(screen.getByText('Network unavailable')).toBeInTheDocument();

    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes('/api/documents')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: 'ok', count: 0, documents: [] }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: 'ok', message: 'DevDocs AI backend is running' }),
      };
    });

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Connected')).toBeInTheDocument();
  });

  it('handles mobile drawer focus, Escape key dismissal, and closed-state visibility', async () => {
    vi.stubGlobal('fetch', mockHealthyFetch());

    render(<App />);
    await screen.findByText('Connected');

    const openButton = screen.getByRole('button', { name: 'Open navigation menu' });
    const sidebar = screen.getByLabelText('Workspace sidebar', { selector: 'aside' });

    expect(openButton).toHaveAttribute('aria-expanded', 'false');
    expect(openButton).toHaveAttribute('aria-controls', 'workspace-sidebar');
    expect(sidebar.className).toContain('invisible');
    expect(sidebar.className).toContain('md:visible');

    // Opening moves focus to the close button
    fireEvent.click(openButton);
    expect(openButton).toHaveAttribute('aria-expanded', 'true');
    expect(sidebar.className).toContain('visible');
    const closeButton = screen.getByRole('button', { name: 'Close navigation menu' });
    expect(closeButton).toHaveFocus();

    // Pressing Escape closes the drawer and restores focus to the trigger button
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(openButton).toHaveAttribute('aria-expanded', 'false');
    expect(openButton).toHaveFocus();
    expect(sidebar.className).toContain('invisible');

    // Closing via the close button also restores focus
    fireEvent.click(openButton);
    fireEvent.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(openButton).toHaveAttribute('aria-expanded', 'false');
    expect(openButton).toHaveFocus();
  });
});
