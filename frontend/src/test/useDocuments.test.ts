import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDocuments } from '../hooks/useDocuments.ts';
import * as documentsApi from '../services/documents.api.ts';
import type { DocumentSummary, UploadedDocument } from '../types/documents.ts';

vi.mock('../services/documents.api.ts', () => ({
  listDocuments: vi.fn(),
  uploadDocuments: vi.fn(),
  getDocumentChunks: vi.fn(),
}));

const sampleDoc: UploadedDocument = {
  documentId: 'doc-1',
  filename: 'server.ts',
  extension: '.ts',
  totalCharacters: 120,
  chunkCount: 1,
  chunks: [
    {
      chunkId: 'doc-1:chunk:0',
      documentId: 'doc-1',
      filename: 'server.ts',
      chunkIndex: 0,
      content: 'export const ready = true;',
      startLine: 1,
      endLine: 1,
    },
  ],
  storageStatus: 'stored',
};

const sampleSummary: DocumentSummary = {
  documentId: 'doc-1',
  filename: 'server.ts',
  chunkCount: 1,
};

describe('useDocuments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(documentsApi.listDocuments).mockResolvedValue({
      status: 'ok',
      count: 0,
      documents: [],
    });
  });

  it('hydrates an empty document list on initial load', async () => {
    const { result } = renderHook(() => useDocuments());

    await waitFor(() => {
      expect(result.current.isLoadingDocuments).toBe(false);
    });

    expect(documentsApi.listDocuments).toHaveBeenCalledTimes(1);
    expect(result.current.documents).toEqual([]);
    expect(result.current.loadError).toBeNull();
    expect(result.current.isUploading).toBe(false);
    expect(result.current.uploadError).toBeNull();
    expect(result.current.uploadSuccess).toBeNull();
    expect(result.current.chunkState.documentId).toBeNull();
  });

  it('hydrates persisted documents from backend and preserves them across remounts', async () => {
    vi.mocked(documentsApi.listDocuments).mockResolvedValue({
      status: 'ok',
      count: 1,
      documents: [sampleSummary],
    });

    const first = renderHook(() => useDocuments());
    await waitFor(() => {
      expect(first.result.current.isLoadingDocuments).toBe(false);
    });
    expect(first.result.current.documents).toEqual([sampleSummary]);
    first.unmount();

    const remounted = renderHook(() => useDocuments());
    await waitFor(() => {
      expect(remounted.result.current.isLoadingDocuments).toBe(false);
    });
    expect(remounted.result.current.documents).toEqual([sampleSummary]);
    expect(documentsApi.listDocuments).toHaveBeenCalledTimes(2);
  });

  it('records loadError when initial document fetch fails', async () => {
    vi.mocked(documentsApi.listDocuments).mockRejectedValueOnce(
      new Error('Failed to reach backend'),
    );

    const { result } = renderHook(() => useDocuments());
    await waitFor(() => {
      expect(result.current.isLoadingDocuments).toBe(false);
    });

    expect(result.current.documents).toEqual([]);
    expect(result.current.loadError).toBe('Failed to reach backend');
  });

  it('prepends newly uploaded documents without duplicating and sets success feedback', async () => {
    vi.mocked(documentsApi.listDocuments).mockResolvedValueOnce({
      status: 'ok',
      count: 1,
      documents: [{ documentId: 'existing-1', filename: 'errors.ts', chunkCount: 2 }],
    });
    vi.mocked(documentsApi.uploadDocuments).mockResolvedValueOnce({
      status: 'ok',
      count: 1,
      documents: [sampleDoc],
    });

    const { result } = renderHook(() => useDocuments());
    await waitFor(() => {
      expect(result.current.isLoadingDocuments).toBe(false);
    });

    const file = new File(['export const ready = true;'], 'server.ts', { type: 'text/plain' });

    let ok = false;
    await act(async () => {
      ok = await result.current.upload([file]);
    });

    expect(ok).toBe(true);
    expect(result.current.documents).toEqual([
      sampleSummary,
      { documentId: 'existing-1', filename: 'errors.ts', chunkCount: 2 },
    ]);
    expect(result.current.uploadSuccess).toBe('Uploaded and indexed 1 document.');
    expect(result.current.uploadError).toBeNull();
    expect(result.current.isUploading).toBe(false);
  });

  it('records upload error message when upload fails', async () => {
    vi.mocked(documentsApi.uploadDocuments).mockRejectedValueOnce(
      new Error('ChromaDB unavailable'),
    );

    const { result } = renderHook(() => useDocuments());
    await waitFor(() => {
      expect(result.current.isLoadingDocuments).toBe(false);
    });

    const file = new File(['test'], 'a.ts', { type: 'text/plain' });

    let ok = true;
    await act(async () => {
      ok = await result.current.upload([file]);
    });

    expect(ok).toBe(false);
    expect(result.current.documents).toEqual([]);
    expect(result.current.uploadError).toBe('ChromaDB unavailable');
    expect(result.current.isUploading).toBe(false);
  });

  it('retrieves and stores document chunks on inspectDocument', async () => {
    vi.mocked(documentsApi.getDocumentChunks).mockResolvedValueOnce({
      status: 'ok',
      documentId: 'doc-1',
      chunkCount: 1,
      chunks: sampleDoc.chunks,
    });

    const { result } = renderHook(() => useDocuments());
    await waitFor(() => {
      expect(result.current.isLoadingDocuments).toBe(false);
    });

    await act(async () => {
      await result.current.inspectDocument({ documentId: 'doc-1', filename: 'server.ts' });
    });

    expect(result.current.chunkState.documentId).toBe('doc-1');
    expect(result.current.chunkState.filename).toBe('server.ts');
    expect(result.current.chunkState.chunks).toEqual(sampleDoc.chunks);
    expect(result.current.chunkState.isLoading).toBe(false);
    expect(result.current.chunkState.error).toBeNull();
  });

  it('handles chunk retrieval errors gracefully', async () => {
    vi.mocked(documentsApi.getDocumentChunks).mockRejectedValueOnce(
      new Error('Document not found'),
    );

    const { result } = renderHook(() => useDocuments());
    await waitFor(() => {
      expect(result.current.isLoadingDocuments).toBe(false);
    });

    await act(async () => {
      await result.current.inspectDocument({ documentId: 'missing', filename: 'missing.ts' });
    });

    expect(result.current.chunkState.error).toBe('Document not found');
    expect(result.current.chunkState.chunks).toEqual([]);
    expect(result.current.chunkState.isLoading).toBe(false);
  });
});
