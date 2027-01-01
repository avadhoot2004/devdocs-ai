import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSearch } from '../hooks/useSearch.ts';
import { ApiError } from '../services/api.ts';
import * as searchApi from '../services/search.api.ts';
import type { SimilarChunk } from '../types/search.ts';

vi.mock('../services/search.api.ts', () => ({
  searchDocuments: vi.fn(),
}));

const sampleChunk: SimilarChunk = {
  chunkId: 'doc-1:chunk:0',
  documentId: 'doc-1',
  filename: 'server.ts',
  chunkIndex: 0,
  content: 'const app = createApp(config);',
  startLine: 1,
  endLine: 10,
  distance: 0.25,
  similarity: 0.75,
};

describe('useSearch', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts with empty state and default filters', () => {
    const { result } = renderHook(() => useSearch());

    expect(result.current.query).toBe('');
    expect(result.current.filters).toEqual({
      topK: 5,
      taskType: 'RETRIEVAL_QUERY',
      minSimilarity: '',
    });
    expect(result.current.results).toEqual([]);
    expect(result.current.totalFound).toBe(0);
    expect(result.current.lastExecutedQuery).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('executes semantic search with configured filters and stores results', async () => {
    vi.mocked(searchApi.searchDocuments).mockResolvedValueOnce({
      query: 'createApp',
      results: [sampleChunk],
      totalFound: 1,
    });

    const { result } = renderHook(() => useSearch());

    act(() => {
      result.current.setQuery('  createApp  ');
      result.current.setFilters({
        topK: 8,
        taskType: 'CODE_RETRIEVAL_QUERY',
        minSimilarity: '0.4',
      });
    });

    let ok = false;
    await act(async () => {
      ok = await result.current.runSearch();
    });

    expect(ok).toBe(true);
    expect(searchApi.searchDocuments).toHaveBeenCalledWith({
      query: 'createApp',
      topK: 8,
      taskType: 'CODE_RETRIEVAL_QUERY',
      minSimilarity: 0.4,
    });
    expect(result.current.results).toEqual([sampleChunk]);
    expect(result.current.totalFound).toBe(1);
    expect(result.current.lastExecutedQuery).toBe('createApp');
  });

  it('rejects empty queries and invalid minSimilarity without calling API', async () => {
    const { result } = renderHook(() => useSearch());

    let ok = true;
    await act(async () => {
      ok = await result.current.runSearch('   ');
    });
    expect(ok).toBe(false);
    expect(result.current.error).toBe('Please enter a search query.');

    act(() => {
      result.current.setQuery('valid');
      result.current.setFilters({
        topK: 5,
        taskType: 'RETRIEVAL_QUERY',
        minSimilarity: '1.5',
      });
    });
    await act(async () => {
      ok = await result.current.runSearch();
    });
    expect(ok).toBe(false);
    expect(result.current.error).toBe('Minimum similarity must be a number between -1 and 1.');
    expect(searchApi.searchDocuments).not.toHaveBeenCalled();
  });

  it('handles API errors safely', async () => {
    vi.mocked(searchApi.searchDocuments).mockRejectedValueOnce(
      new ApiError('ChromaDB unavailable', 503, 'VECTOR_STORE_UNAVAILABLE'),
    );

    const { result } = renderHook(() => useSearch());
    act(() => {
      result.current.setQuery('auth');
    });

    await act(async () => {
      await result.current.runSearch();
    });

    expect(result.current.error).toBe('ChromaDB unavailable');
    expect(result.current.isLoading).toBe(false);
  });

  it('prevents duplicate submissions while a search is in flight', async () => {
    let resolveSearch!: (value: Awaited<ReturnType<typeof searchApi.searchDocuments>>) => void;
    vi.mocked(searchApi.searchDocuments).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSearch = resolve;
        }),
    );

    const { result } = renderHook(() => useSearch());

    let firstPromise!: Promise<boolean>;
    let secondResult = true;

    await act(async () => {
      firstPromise = result.current.runSearch('first query');
      secondResult = await result.current.runSearch('duplicate query');
    });

    expect(secondResult).toBe(false);
    expect(searchApi.searchDocuments).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSearch({ query: 'first query', results: [], totalFound: 0 });
      await firstPromise;
    });

    expect(result.current.isLoading).toBe(false);
  });

  it('clears previous results and errors', async () => {
    vi.mocked(searchApi.searchDocuments).mockResolvedValueOnce({
      query: 'test',
      results: [sampleChunk],
      totalFound: 1,
    });

    const { result } = renderHook(() => useSearch());
    await act(async () => {
      await result.current.runSearch('test');
    });
    expect(result.current.results).toHaveLength(1);

    act(() => {
      result.current.clearResults();
    });
    expect(result.current.results).toEqual([]);
    expect(result.current.totalFound).toBe(0);
    expect(result.current.lastExecutedQuery).toBeNull();
    expect(result.current.error).toBeNull();
  });
});
