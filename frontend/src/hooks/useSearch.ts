import { useCallback, useRef, useState } from 'react';
import { ApiError } from '../services/api.ts';
import { searchDocuments } from '../services/search.api.ts';
import type { QueryTaskType, SimilarChunk } from '../types/search.ts';

export interface SearchFilterValues {
  topK: number;
  taskType: QueryTaskType;
  minSimilarity: string;
}

export const DEFAULT_SEARCH_FILTERS: SearchFilterValues = {
  topK: 5,
  taskType: 'RETRIEVAL_QUERY',
  minSimilarity: '',
};

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Unable to complete semantic search. Please try again.';
}

function parseOptionalMinSimilarity(raw: string): number | undefined | 'invalid' {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < -1 || value > 1) {
    return 'invalid';
  }
  return value;
}

export function useSearch() {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilterValues>(DEFAULT_SEARCH_FILTERS);
  const [results, setResults] = useState<SimilarChunk[]>([]);
  const [totalFound, setTotalFound] = useState(0);
  const [lastExecutedQuery, setLastExecutedQuery] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const runSearch = useCallback(
    async (overrideQuery?: string): Promise<boolean> => {
      const targetQuery = (overrideQuery ?? query).trim();
      if (targetQuery.length === 0) {
        setError('Please enter a search query.');
        return false;
      }

      const parsedMinSim = parseOptionalMinSimilarity(filters.minSimilarity);
      if (parsedMinSim === 'invalid') {
        setError('Minimum similarity must be a number between -1 and 1.');
        return false;
      }

      if (inFlightRef.current) {
        return false;
      }

      inFlightRef.current = true;
      setIsLoading(true);
      setError(null);

      try {
        const response = await searchDocuments({
          query: targetQuery,
          topK: filters.topK,
          taskType: filters.taskType,
          ...(parsedMinSim !== undefined ? { minSimilarity: parsedMinSim } : {}),
        });

        setResults(response.results);
        setTotalFound(response.totalFound);
        setLastExecutedQuery(response.query);
        return true;
      } catch (err) {
        setError(getSafeErrorMessage(err));
        return false;
      } finally {
        inFlightRef.current = false;
        setIsLoading(false);
      }
    },
    [query, filters],
  );

  const clearResults = useCallback(() => {
    setResults([]);
    setTotalFound(0);
    setLastExecutedQuery(null);
    setError(null);
  }, []);

  return {
    query,
    setQuery,
    filters,
    setFilters,
    results,
    totalFound,
    lastExecutedQuery,
    isLoading,
    error,
    runSearch,
    clearResults,
  };
}
