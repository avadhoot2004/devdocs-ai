import { describe, expect, it, vi } from 'vitest';
import { SemanticRetrievalService } from '../src/retrieval/retrievalService.js';
import type { RetrievalDependencies } from '../src/retrieval/types.js';
import { AppError } from '../src/utils/errors.js';
import type { SimilarChunkRecord } from '../src/vectorstore/types.js';

function makeMatch(overrides: Partial<SimilarChunkRecord> = {}): SimilarChunkRecord {
  return {
    chunkId: 'doc-1:chunk:0',
    documentId: 'doc-1',
    filename: 'auth.ts',
    chunkIndex: 0,
    content: 'export function verifyToken() {}',
    startLine: 1,
    endLine: 5,
    distance: 0.2,
    similarity: 0.8,
    ...overrides,
  };
}

function createMockDeps(
  matches: SimilarChunkRecord[] = [makeMatch()],
  queryVector: number[] = [0.1, 0.2, 0.3],
): RetrievalDependencies {
  return {
    embeddingService: {
      embedQuery: vi.fn(async () => queryVector),
    },
    vectorRepository: {
      searchSimilar: vi.fn(async () => matches),
    },
  };
}

describe('SemanticRetrievalService', () => {
  it('retrieves matching chunks with default RETRIEVAL_QUERY task type and topK 5', async () => {
    const match = makeMatch();
    const deps = createMockDeps([match], [0.5, 0.5]);
    const service = new SemanticRetrievalService(deps);

    const result = await service.retrieve('  how does token verification work?  ');

    expect(deps.embeddingService.embedQuery).toHaveBeenCalledWith(
      'how does token verification work?',
      'RETRIEVAL_QUERY',
    );
    expect(deps.vectorRepository.searchSimilar).toHaveBeenCalledWith([0.5, 0.5], 5);
    expect(result).toEqual({
      query: 'how does token verification work?',
      results: [match],
      totalFound: 1,
    });
  });

  it('supports CODE_RETRIEVAL_QUERY task type and custom topK', async () => {
    const deps = createMockDeps([makeMatch()], [0.9, 0.1]);
    const service = new SemanticRetrievalService(deps);

    await service.retrieve('find verifyToken function', {
      taskType: 'CODE_RETRIEVAL_QUERY',
      topK: 12,
    });

    expect(deps.embeddingService.embedQuery).toHaveBeenCalledWith(
      'find verifyToken function',
      'CODE_RETRIEVAL_QUERY',
    );
    expect(deps.vectorRepository.searchSimilar).toHaveBeenCalledWith([0.9, 0.1], 12);
  });

  it('filters results below minSimilarity and orders descending by similarity', async () => {
    const low = makeMatch({ chunkId: 'low', distance: 0.7, similarity: 0.3 });
    const mid = makeMatch({ chunkId: 'mid', distance: 0.4, similarity: 0.6 });
    const high = makeMatch({ chunkId: 'high', distance: 0.1, similarity: 0.9 });

    const deps = createMockDeps([mid, low, high]);
    const service = new SemanticRetrievalService(deps);

    const result = await service.retrieve('query', { minSimilarity: 0.5 });

    expect(result.results.map((r) => r.chunkId)).toEqual(['high', 'mid']);
    expect(result.totalFound).toBe(2);
  });

  it('supports default minSimilarity configured via constructor defaults', async () => {
    const low = makeMatch({ chunkId: 'low', similarity: 0.2, distance: 0.8 });
    const high = makeMatch({ chunkId: 'high', similarity: 0.75, distance: 0.25 });
    const deps = createMockDeps([low, high]);
    const service = new SemanticRetrievalService(deps, { topK: 3, minSimilarity: 0.5 });

    const result = await service.retrieve('query');

    expect(deps.vectorRepository.searchSimilar).toHaveBeenCalledWith([0.1, 0.2, 0.3], 3);
    expect(result.results.map((r) => r.chunkId)).toEqual(['high']);
    expect(result.totalFound).toBe(1);
  });

  it('returns an empty RetrievalResult when no chunks match', async () => {
    const deps = createMockDeps([]);
    const service = new SemanticRetrievalService(deps);

    const result = await service.retrieve('unrelated question');

    expect(result).toEqual({
      query: 'unrelated question',
      results: [],
      totalFound: 0,
    });
  });

  it('rejects empty or whitespace-only queries without calling dependencies', async () => {
    const deps = createMockDeps();
    const service = new SemanticRetrievalService(deps);

    await expect(service.retrieve('')).rejects.toThrow(/must not be empty/i);
    await expect(service.retrieve('   \n\t  ')).rejects.toThrow(/must not be empty/i);
    expect(deps.embeddingService.embedQuery).not.toHaveBeenCalled();
    expect(deps.vectorRepository.searchSimilar).not.toHaveBeenCalled();
  });

  it('rejects invalid topK values outside integer range [1, 20]', async () => {
    const deps = createMockDeps();
    const service = new SemanticRetrievalService(deps);

    await expect(service.retrieve('query', { topK: 0 })).rejects.toThrow(/between 1 and 20/i);
    await expect(service.retrieve('query', { topK: 21 })).rejects.toThrow(/between 1 and 20/i);
    await expect(service.retrieve('query', { topK: 2.5 })).rejects.toThrow(/between 1 and 20/i);
    expect(deps.embeddingService.embedQuery).not.toHaveBeenCalled();
  });

  it('rejects minSimilarity values outside [-1, 1] or non-finite numbers', async () => {
    const deps = createMockDeps();
    const service = new SemanticRetrievalService(deps);

    await expect(service.retrieve('query', { minSimilarity: -1.1 })).rejects.toThrow(/between -1 and 1/i);
    await expect(service.retrieve('query', { minSimilarity: 1.01 })).rejects.toThrow(/between -1 and 1/i);
    await expect(service.retrieve('query', { minSimilarity: Number.NaN })).rejects.toThrow(
      /between -1 and 1/i,
    );
    expect(deps.embeddingService.embedQuery).not.toHaveBeenCalled();
  });

  it('propagates embedding service failures without calling vector repository', async () => {
    const deps = createMockDeps();
    vi.mocked(deps.embeddingService.embedQuery).mockRejectedValueOnce(
      new AppError('Gemini API unavailable', 502, 'EMBEDDING_ERROR'),
    );
    const service = new SemanticRetrievalService(deps);

    await expect(service.retrieve('query')).rejects.toThrow(/Gemini API unavailable/);
    expect(deps.vectorRepository.searchSimilar).not.toHaveBeenCalled();
  });

  it('propagates vector repository failures', async () => {
    const deps = createMockDeps();
    vi.mocked(deps.vectorRepository.searchSimilar).mockRejectedValueOnce(
      new AppError('ChromaDB unreachable', 502, 'VECTOR_STORE_ERROR'),
    );
    const service = new SemanticRetrievalService(deps);

    await expect(service.retrieve('query')).rejects.toThrow(/ChromaDB unreachable/);
  });
});
