import { describe, expect, it, vi } from 'vitest';
import { GeminiEmbeddingClient, l2Normalize } from '../src/embeddings/embeddingClient.js';
import type { EmbedContentApi } from '../src/embeddings/types.js';

function makeVector(dimensions: number, fill = 1): number[] {
  return Array.from({ length: dimensions }, () => fill);
}

describe('l2Normalize', () => {
  it('scales a vector to unit length', () => {
    const normalized = l2Normalize([3, 4]);
    expect(normalized[0]).toBeCloseTo(0.6);
    expect(normalized[1]).toBeCloseTo(0.8);
  });
});

describe('GeminiEmbeddingClient', () => {
  it('generates normalized 768-dimensional document embeddings with RETRIEVAL_DOCUMENT task type', async () => {
    const embedContent = vi.fn<EmbedContentApi['embedContent']>().mockResolvedValue({
      embeddings: [
        { values: makeVector(768, 2) },
        { values: makeVector(768, 3) },
      ],
    });

    const client = new GeminiEmbeddingClient(
      { model: 'gemini-embedding-001', dimensions: 768 },
      { embedContent },
    );

    const vectors = await client.embedDocuments(['chunk one', 'chunk two']);

    expect(embedContent).toHaveBeenCalledWith({
      model: 'gemini-embedding-001',
      contents: ['chunk one', 'chunk two'],
      config: {
        taskType: 'RETRIEVAL_DOCUMENT',
        outputDimensionality: 768,
        abortSignal: expect.any(AbortSignal),
      },
    });
    expect(vectors).toHaveLength(2);
    expect(vectors[0]).toHaveLength(768);

    const norm = Math.sqrt(vectors[0]!.reduce((acc, v) => acc + v * v, 0));
    expect(norm).toBeCloseTo(1, 5);
  });

  it('supports batching across multiple API calls when inputs exceed batchSize', async () => {
    const embedContent = vi.fn<EmbedContentApi['embedContent']>().mockImplementation(async ({ contents }) => ({
      embeddings: contents.map(() => ({ values: makeVector(4, 1) })),
    }));

    const client = new GeminiEmbeddingClient(
      { model: 'gemini-embedding-001', dimensions: 4, batchSize: 2 },
      { embedContent },
    );

    const vectors = await client.embedDocuments(['a', 'b', 'c', 'd', 'e']);

    expect(embedContent).toHaveBeenCalledTimes(3);
    expect(vectors).toHaveLength(5);
  });

  it('supports RETRIEVAL_QUERY and CODE_RETRIEVAL_QUERY for query embeddings', async () => {
    const embedContent = vi.fn<EmbedContentApi['embedContent']>().mockResolvedValue({
      embeddings: [{ values: makeVector(4, 1) }],
    });

    const client = new GeminiEmbeddingClient(
      { model: 'gemini-embedding-001', dimensions: 4 },
      { embedContent },
    );

    await client.embedQuery('how does auth work?');
    expect(embedContent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          taskType: 'RETRIEVAL_QUERY',
          outputDimensionality: 4,
          abortSignal: expect.any(AbortSignal),
        }),
      }),
    );

    await client.embedQuery('find chunkText function', 'CODE_RETRIEVAL_QUERY');
    expect(embedContent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          taskType: 'CODE_RETRIEVAL_QUERY',
          outputDimensionality: 4,
          abortSignal: expect.any(AbortSignal),
        }),
      }),
    );
  });

  it('rejects empty inputs without calling Gemini API', async () => {
    const embedContent = vi.fn<EmbedContentApi['embedContent']>();
    const client = new GeminiEmbeddingClient(
      { model: 'gemini-embedding-001', dimensions: 4 },
      { embedContent },
    );

    await expect(client.embedDocuments([])).rejects.toThrow(/empty input list/i);
    await expect(client.embedDocuments(['valid', '   '])).rejects.toThrow(/empty text/i);
    await expect(client.embedQuery('  ')).rejects.toThrow(/empty query/i);
    expect(embedContent).not.toHaveBeenCalled();
  });

  it('rejects embedding responses with unexpected dimensions', async () => {
    const embedContent = vi.fn<EmbedContentApi['embedContent']>().mockResolvedValue({
      embeddings: [{ values: makeVector(3, 1) }],
    });

    const client = new GeminiEmbeddingClient(
      { model: 'gemini-embedding-001', dimensions: 768 },
      { embedContent },
    );

    await expect(client.embedDocuments(['hello'])).rejects.toThrow(/expected 768, received 3/i);
  });

  it('redacts accidental API key values from upstream error messages', async () => {
    const embedContent = vi
      .fn<EmbedContentApi['embedContent']>()
      .mockRejectedValue(new Error('Request failed for key=AIzaFakeSecretKey12345'));

    const client = new GeminiEmbeddingClient(
      { model: 'gemini-embedding-001', dimensions: 4 },
      { embedContent },
    );

    await expect(client.embedDocuments(['hello'])).rejects.toThrow(/key=\[REDACTED\]/);
  });

  it('throws a clear configuration error when GEMINI_API_KEY is missing', async () => {
    const client = new GeminiEmbeddingClient({
      model: 'gemini-embedding-001',
      dimensions: 768,
    });

    await expect(client.embedDocuments(['hello'])).rejects.toThrow(/GEMINI_API_KEY is not configured/i);
  });

  it('rejects non-positive or non-integer timeoutMs values', () => {
    expect(
      () => new GeminiEmbeddingClient({ model: 'gemini-embedding-001', dimensions: 4, timeoutMs: 0 }),
    ).toThrow(/GEMINI_TIMEOUT_MS must be a positive integer/i);
    expect(
      () => new GeminiEmbeddingClient({ model: 'gemini-embedding-001', dimensions: 4, timeoutMs: 1.5 }),
    ).toThrow(/GEMINI_TIMEOUT_MS must be a positive integer/i);
  });

  it('aborts stalled requests and throws 504 EMBEDDING_TIMEOUT', async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
      let capturedSignal: AbortSignal | undefined;

      const embedContent = vi
        .fn<EmbedContentApi['embedContent']>()
        .mockImplementation(({ config }) => {
          capturedSignal = config.abortSignal;
          return new Promise((_resolve, reject) => {
            config.abortSignal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          });
        });

      const client = new GeminiEmbeddingClient(
        { model: 'gemini-embedding-001', dimensions: 4, timeoutMs: 500 },
        { embedContent },
      );

      const pending = client.embedQuery('stalled query');
      const assertion = expect(pending).rejects.toMatchObject({
        statusCode: 504,
        code: 'EMBEDDING_TIMEOUT',
      });

      await vi.advanceTimersByTimeAsync(500);
      await assertion;

      expect(capturedSignal?.aborted).toBe(true);
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears the timeout timer when an embedding request succeeds', async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
      const embedContent = vi.fn<EmbedContentApi['embedContent']>().mockResolvedValue({
        embeddings: [{ values: makeVector(4, 1) }],
      });

      const client = new GeminiEmbeddingClient(
        { model: 'gemini-embedding-001', dimensions: 4, timeoutMs: 5000 },
        { embedContent },
      );

      await client.embedQuery('quick query');
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
