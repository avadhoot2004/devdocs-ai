import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChunkViewer } from '../components/documents/ChunkViewer.tsx';
import { DocumentList } from '../components/documents/DocumentList.tsx';
import type { DocumentSummary } from '../types/documents.ts';

const sampleDoc: DocumentSummary = {
  documentId: 'doc-1',
  filename: 'auth-middleware.ts',
  chunkCount: 2,
};

describe('DocumentList', () => {
  it('renders loading and error states cleanly', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <DocumentList documents={[]} activeDocumentId={null} isLoading onInspect={vi.fn()} />,
    );
    expect(screen.getByText('Loading indexed documents...')).toBeInTheDocument();

    rerender(
      <DocumentList
        documents={[]}
        activeDocumentId={null}
        error="ChromaDB unavailable"
        onRetry={onRetry}
        onInspect={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('ChromaDB unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders an empty state when no documents are indexed', () => {
    render(<DocumentList documents={[]} activeDocumentId={null} onInspect={vi.fn()} />);
    expect(screen.getByText('No documents indexed yet')).toBeInTheDocument();
  });

  it('renders document metadata and invokes onInspect when clicked', () => {
    const onInspect = vi.fn();
    render(
      <DocumentList documents={[sampleDoc]} activeDocumentId={null} onInspect={onInspect} />,
    );

    expect(screen.getByText('auth-middleware.ts')).toBeInTheDocument();
    expect(screen.getByText('.ts')).toBeInTheDocument();
    expect(screen.getByText('stored')).toBeInTheDocument();
    expect(screen.getByText(/2 chunks/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Inspect Chunks' }));
    expect(onInspect).toHaveBeenCalledWith(sampleDoc);
  });
});

describe('ChunkViewer', () => {
  it('renders loading and error states cleanly', () => {
    const { rerender } = render(
      <ChunkViewer
        state={{
          documentId: 'doc-1',
          filename: 'auth-middleware.ts',
          chunks: [],
          isLoading: true,
          error: null,
        }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Loading stored chunks...')).toBeInTheDocument();

    rerender(
      <ChunkViewer
        state={{
          documentId: 'doc-1',
          filename: 'auth-middleware.ts',
          chunks: [],
          isLoading: false,
          error: 'Failed to load stored chunks.',
        }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load stored chunks.');
  });

  it('renders stored chunk content with index, filename, and line range', () => {
    const onClose = vi.fn();
    render(
      <ChunkViewer
        state={{
          documentId: 'doc-1',
          filename: 'auth-middleware.ts',
          isLoading: false,
          error: null,
          chunks: [
            {
              chunkId: 'doc-1:chunk:0',
              documentId: 'doc-1',
              filename: 'auth-middleware.ts',
              chunkIndex: 0,
              startLine: 10,
              endLine: 25,
              content: '  export function checkAuth() {\n    return true;\n  }',
            },
          ],
        }}
        onClose={onClose}
      />,
    );

    expect(screen.getByText(/Chunk #0/)).toBeInTheDocument();
    expect(screen.getByText('Lines 10–25')).toBeInTheDocument();
    expect(screen.getByText(/export function checkAuth/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close chunk viewer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
