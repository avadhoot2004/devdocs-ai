import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { EmbeddingService } from '../src/embeddings/types.js';
import type { RetrievalResult, RetrievalService } from '../src/retrieval/types.js';
import { AppError } from '../src/utils/errors.js';
import type { SimilarChunkRecord, VectorRepository } from '../src/vectorstore/types.js';

function makeResult(overrides: Partial<SimilarChunkRecord> = {}): SimilarChunkRecord {
  return {
    chunkId: 'doc-1:chunk:0',
    documentId: 'doc-1',
    filename: 'auth.ts',
    chunkIndex: 0,
    content: 'export function authMiddleware() {}',
    startLine: 1,
    endLine: 12,
    distance: 0.2,
    similarity: 0.8,
    ...overrides,
  };
}

describe('POST /api/search', () => {
  it('returns 200 with retrieved chunks, metadata, and similarity scores', async () => {
    const retrievalPayload: RetrievalResult = {
      query: 'JWT auth',
      results: [makeResult()],
      totalFound: 1,
    };
    const retrievalService: Pick<RetrievalService, 'retrieve'> = {
      retrieve: vi.fn(async () => retrievalPayload),
    };
    const llmService = { generateAnswer: vi.fn() };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { retrievalService, llmService },
    );

    const response = await request(app).post('/api/search').send({ query: '  JWT auth  ' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(retrievalPayload);
    expect(retrievalService.retrieve).toHaveBeenCalledWith('JWT auth', undefined);
    expect(llmService.generateAnswer).not.toHaveBeenCalled();
  });

  it('wires query embedding and vector search flow through SemanticRetrievalService when not overridden', async () => {
    const match = makeResult();
    const embeddingService: EmbeddingService = {
      embedDocuments: vi.fn(),
      embedQuery: vi.fn(async () => [0.25, 0.75]),
    };
    const vectorRepository: VectorRepository = {
      initialize: vi.fn(),
      healthCheck: vi.fn(),
      addChunks: vi.fn(),
      getChunksByDocumentId: vi.fn(),
      listDocuments: vi.fn(async () => []),
      searchSimilar: vi.fn(async () => [match]),
      deleteByDocumentId: vi.fn(),
      countChunks: vi.fn(),
    };
    const llmService = { generateAnswer: vi.fn() };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { embeddingService, vectorRepository, llmService },
    );

    const response = await request(app)
      .post('/api/search')
      .send({ query: 'auth middleware', topK: 3, minSimilarity: 0.5, taskType: 'CODE_RETRIEVAL_QUERY' });

    expect(response.status).toBe(200);
    expect(embeddingService.embedQuery).toHaveBeenCalledWith(
      'auth middleware',
      'CODE_RETRIEVAL_QUERY',
    );
    expect(vectorRepository.searchSimilar).toHaveBeenCalledWith([0.25, 0.75], 3);
    expect(response.body.totalFound).toBe(1);
    expect(llmService.generateAnswer).not.toHaveBeenCalled();
  });

  it('forwards taskType, topK, and minSimilarity options', async () => {
    const retrievalService = {
      retrieve: vi.fn(async (query: string) => ({ query, results: [], totalFound: 0 })),
    };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { retrievalService },
    );

    const response = await request(app).post('/api/search').send({
      query: 'JWT authentication middleware',
      topK: 5,
      minSimilarity: 0.3,
      taskType: 'CODE_RETRIEVAL_QUERY',
    });

    expect(response.status).toBe(200);
    expect(retrievalService.retrieve).toHaveBeenCalledWith('JWT authentication middleware', {
      topK: 5,
      minSimilarity: 0.3,
      taskType: 'CODE_RETRIEVAL_QUERY',
    });
  });

  it('returns empty results gracefully', async () => {
    const retrievalService = {
      retrieve: vi.fn(async () => ({ query: 'nothing', results: [], totalFound: 0 })),
    };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { retrievalService },
    );

    const response = await request(app).post('/api/search').send({ query: 'nothing' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ query: 'nothing', results: [], totalFound: 0 });
  });

  it('rejects missing or empty query with 400 VALIDATION_ERROR', async () => {
    const retrievalService = { retrieve: vi.fn() };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { retrievalService },
    );

    const missing = await request(app).post('/api/search').send({});
    const blank = await request(app).post('/api/search').send({ query: '   ' });

    expect(missing.status).toBe(400);
    expect(missing.body.code).toBe('VALIDATION_ERROR');
    expect(blank.status).toBe(400);
    expect(blank.body.code).toBe('VALIDATION_ERROR');
    expect(retrievalService.retrieve).not.toHaveBeenCalled();
  });

  it('rejects invalid topK values with 400 VALIDATION_ERROR', async () => {
    const retrievalService = { retrieve: vi.fn() };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { retrievalService },
    );

    const low = await request(app).post('/api/search').send({ query: 'test', topK: 0 });
    const high = await request(app).post('/api/search').send({ query: 'test', topK: 21 });

    expect(low.status).toBe(400);
    expect(high.status).toBe(400);
    expect(retrievalService.retrieve).not.toHaveBeenCalled();
  });

  it('rejects invalid minSimilarity and unsupported taskType with 400 VALIDATION_ERROR', async () => {
    const retrievalService = { retrieve: vi.fn() };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { retrievalService },
    );

    const badSim = await request(app)
      .post('/api/search')
      .send({ query: 'test', minSimilarity: 2 });
    const badTask = await request(app)
      .post('/api/search')
      .send({ query: 'test', taskType: 'RETRIEVAL_DOCUMENT' });

    expect(badSim.status).toBe(400);
    expect(badTask.status).toBe(400);
    expect(retrievalService.retrieve).not.toHaveBeenCalled();
  });

  it('delegates retrieval errors to centralized error handler', async () => {
    const retrievalService = {
      retrieve: vi.fn(async () => {
        throw new AppError('Vector store error', 502, 'VECTOR_STORE_ERROR');
      }),
    };
    const app = createApp(
      { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
      { retrievalService },
    );

    const response = await request(app).post('/api/search').send({ query: 'test' });

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      status: 'error',
      code: 'VECTOR_STORE_ERROR',
      message: 'Vector store error',
    });
  });
});
