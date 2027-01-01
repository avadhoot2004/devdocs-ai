import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App.tsx';

function mockHealthyFetch() {
  return vi.fn().mockImplementation(async (url: string) => {
    if (String(url).includes('/api/documents')) {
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
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('switches active navigation and placeholder content without re-fetching backend health', async () => {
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
    expect(
      screen.getByText('Find relevant code and documentation using semantic retrieval.'),
    ).toBeInTheDocument();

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

  it('shows Disconnected status gracefully and allows retrying backend health check', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'ok',
          message: 'DevDocs AI backend is running',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
    expect(screen.getByText('Network unavailable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('supports opening and closing the mobile navigation menu', async () => {
    vi.stubGlobal('fetch', mockHealthyFetch());

    render(<App />);
    await screen.findByText('Connected');

    const openButton = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(openButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(openButton);
    expect(openButton).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(openButton).toHaveAttribute('aria-expanded', 'false');
  });
});
