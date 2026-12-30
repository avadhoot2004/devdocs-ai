import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App.tsx';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the main DevDocs AI heading and shows connected status on healthy response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'ok',
          message: 'DevDocs AI backend is running',
        }),
      }),
    );

    render(<App />);

    expect(screen.getByRole('heading', { name: 'DevDocs AI' })).toBeInTheDocument();
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('DevDocs AI backend is running')).toBeInTheDocument();
  });

  it('shows disconnected status gracefully when the backend request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new Error('Network unavailable')),
    );

    render(<App />);

    expect(screen.getByRole('heading', { name: 'DevDocs AI' })).toBeInTheDocument();
    expect(await screen.findByText('Disconnected')).toBeInTheDocument();
    expect(screen.getByText('Network unavailable')).toBeInTheDocument();
  });
});
