import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, getApiBaseUrl, requestJson } from '../services/api.ts';
import { askQuestion } from '../services/chat.api.ts';
import { getDocumentChunks, uploadDocuments } from '../services/documents.api.ts';
import { searchDocuments } from '../services/search.api.ts';

function mockFetchResponse(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
  };
}

describe('Frontend API layer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('getApiBaseUrl', () => {
    it('returns configured VITE_API_BASE_URL without trailing slashes', () => {
      vi.stubEnv('VITE_API_BASE_URL', 'https://api.devdocs.local///');
      expect(getApiBaseUrl()).toBe('https://api.devdocs.local');
    });

    it('falls back to localhost:3001 when env variable is empty', () => {
      vi.stubEnv('VITE_API_BASE_URL', '   ');
      expect(getApiBaseUrl()).toBe('http://localhost:3001');
    });
  });

  describe('requestJson', () => {
    it('parses successful JSON responses', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(mockFetchResponse({ value: 42 })));

      const result = await requestJson<{ value: number }>('/api/example');
      expect(result).toEqual({ value: 42 });
    });

    it('parses backend error payloads into ApiError with status and code', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(
          mockFetchResponse(
            { status: 'error', code: 'VALIDATION_ERROR', message: 'question is required' },
            { ok: false, status: 400 },
          ),
        ),
      );

      await expect(requestJson('/api/chat')).rejects.toMatchObject({
        name: 'ApiError',
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'question is required',
      });
    });

    it('handles malformed error payloads gracefully', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue(mockFetchResponse({ unexpected: true }, { ok: false, status: 502 })),
      );

      await expect(requestJson('/api/chat')).rejects.toMatchObject({
        name: 'ApiError',
        status: 502,
        code: 'HTTP_ERROR',
        message: 'Request failed with HTTP 502',
      });
    });

    it('wraps network failures in ApiError with NETWORK_ERROR code', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Failed to fetch')));

      await expect(requestJson('/api/search')).rejects.toMatchObject({
        name: 'ApiError',
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Failed to fetch',
      });
    });

    it('throws INVALID_JSON when a 2xx response contains invalid JSON', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => {
            throw new SyntaxError('Unexpected token');
          },
        }),
      );

      await expect(requestJson('/api/search')).rejects.toMatchObject({
        name: 'ApiError',
        status: 200,
        code: 'INVALID_JSON',
      });
    });
  });

  describe('documents.api', () => {
    it('uploads files using FormData with field name "files" and no manual Content-Type header', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse(
          { status: 'ok', count: 1, documents: [] },
          { ok: true, status: 201 },
        ),
      );
      vi.stubGlobal('fetch', fetchMock);

      const file = new File(['export const x = 1;'], 'sample.ts', { type: 'text/plain' });
      const result = await uploadDocuments([file]);

      expect(result.status).toBe('ok');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('http://localhost:3001/api/documents/upload');
      expect(init.method).toBe('POST');
      expect(init.body).toBeInstanceOf(FormData);
      expect((init.body as FormData).getAll('files')).toHaveLength(1);
      expect((init.headers as Headers).has('Content-Type')).toBe(false);
    });

    it('rejects empty file arrays before calling fetch', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      await expect(uploadDocuments([])).rejects.toBeInstanceOf(ApiError);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('retrieves stored chunks for a documentId', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({ status: 'ok', documentId: 'doc-1', chunkCount: 0, chunks: [] }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const result = await getDocumentChunks('doc-1');
      expect(result.documentId).toBe('doc-1');
      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3001/api/documents/doc-1/chunks',
        expect.objectContaining({ method: 'GET' }),
      );
    });
  });

  describe('chat.api', () => {
    it('posts trimmed question and optional retrieval settings to /api/chat', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({
          question: 'How does startup work?',
          answer: 'It calls startServer() [1].',
          sources: [{ sourceId: 1, filename: 'server.ts', chunkIndex: 0, startLine: 1, endLine: 21 }],
          hasSufficientContext: true,
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const response = await askQuestion({
        question: '  How does startup work?  ',
        topK: 5,
        minSimilarity: 0.4,
      });

      expect(response.sources).toHaveLength(1);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('http://localhost:3001/api/chat');
      expect(init.method).toBe('POST');
      expect((init.headers as Headers).get('Content-Type')).toBe('application/json');
      expect(JSON.parse(init.body as string)).toEqual({
        question: 'How does startup work?',
        topK: 5,
        minSimilarity: 0.4,
      });
    });
  });

  describe('search.api', () => {
    it('posts search query with topK, minSimilarity, and taskType to /api/search', async () => {
      const fetchMock = vi.fn().mockResolvedValue(
        mockFetchResponse({
          query: 'chunkText function',
          results: [],
          totalFound: 0,
        }),
      );
      vi.stubGlobal('fetch', fetchMock);

      const response = await searchDocuments({
        query: '  chunkText function  ',
        topK: 3,
        minSimilarity: 0.25,
        taskType: 'CODE_RETRIEVAL_QUERY',
      });

      expect(response.totalFound).toBe(0);
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('http://localhost:3001/api/search');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({
        query: 'chunkText function',
        topK: 3,
        minSimilarity: 0.25,
        taskType: 'CODE_RETRIEVAL_QUERY',
      });
    });
  });
});
