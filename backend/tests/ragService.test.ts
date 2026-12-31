import { describe, expect, it, vi } from 'vitest';
import { DefaultRagService, INSUFFICIENT_CONTEXT_ANSWER, type RagDependencies } from '../src/services/rag.service.js';
import { AppError } from '../src/utils/errors.js';
import type { SimilarChunkRecord } from '../src/vectorstore/types.js';

function makeChunk(overrides: Partial<SimilarChunkRecord> = {}): SimilarChunkRecord {
  return {
    chunkId: 'doc-1:chunk:0',
    documentId: 'doc-1',
    filename: 'auth.ts',
    chunkIndex: 0,
    content: 'export function verifyToken() { return true; }',
    startLine: 15,
    endLine: 32,
    distance: 0.15,
    similarity: 0.85,
    ...overrides,
  };
}

function createMockDeps(
  chunks: SimilarChunkRecord[] = [makeChunk()],
  answer = 'Token verification is handled by verifyToken [1].',
): RagDependencies {
  return {
    retrievalService: {
      retrieve: vi.fn(async (query: string) => ({
        query,
        results: chunks,
        totalFound: chunks.length,
      })),
    },
    llmService: {
      generateAnswer: vi.fn(async () => answer),
    },
  };
}

describe('DefaultRagService', () => {
  it('orchestrates retrieval, prompt building, Gemini generation, and backend source attribution', async () => {
    const chunks = [
      makeChunk({
        chunkId: 'doc-1:chunk:0',
        filename: 'auth.ts',
        chunkIndex: 0,
        startLine: 15,
        endLine: 32,
        content: 'verifyToken implementation',
      }),
      makeChunk({
        chunkId: 'doc-2:chunk:1',
        filename: 'middleware.ts',
        chunkIndex: 1,
        startLine: 10,
        endLine: 24,
        content: 'requireAuth middleware',
      }),
    ];
    const deps = createMockDeps(chunks, 'Auth uses verifyToken [1] inside requireAuth [2].');
    const service = new DefaultRagService(deps);

    const response = await service.answerQuestion('  How does authentication work?  ');

    expect(deps.retrievalService.retrieve).toHaveBeenCalledWith(
      'How does authentication work?',
      undefined,
    );
    expect(deps.llmService.generateAnswer).toHaveBeenCalledTimes(1);

    const sentPrompt = vi.mocked(deps.llmService.generateAnswer).mock.calls[0]?.[0] ?? '';
    expect(sentPrompt).toContain('[Source 1]');
    expect(sentPrompt).toContain('Filename: auth.ts');
    expect(sentPrompt).toContain('Lines: 15-32');
    expect(sentPrompt).toContain('[Source 2]');
    expect(sentPrompt).toContain('Filename: middleware.ts');
    expect(sentPrompt).toContain('Lines: 10-24');
    expect(sentPrompt).toContain('How does authentication work?');

    expect(response).toEqual({
      question: 'How does authentication work?',
      answer: 'Auth uses verifyToken [1] inside requireAuth [2].',
      sources: [
        { sourceId: 1, filename: 'auth.ts', chunkIndex: 0, startLine: 15, endLine: 32 },
        { sourceId: 2, filename: 'middleware.ts', chunkIndex: 1, startLine: 10, endLine: 24 },
      ],
      hasSufficientContext: true,
    });
  });

  it('forwards retrieval options such as topK, minSimilarity, and taskType', async () => {
    const deps = createMockDeps();
    const service = new DefaultRagService(deps);
    const options = { topK: 3, minSimilarity: 0.4, taskType: 'CODE_RETRIEVAL_QUERY' as const };

    await service.answerQuestion('Find verifyToken', options);

    expect(deps.retrievalService.retrieve).toHaveBeenCalledWith('Find verifyToken', options);
  });

  it('returns insufficient context without calling Gemini when retrieval is empty', async () => {
    const deps = createMockDeps([]);
    const service = new DefaultRagService(deps);

    const response = await service.answerQuestion('What is the deployment URL?');

    expect(response).toEqual({
      question: 'What is the deployment URL?',
      answer: INSUFFICIENT_CONTEXT_ANSWER,
      sources: [],
      hasSufficientContext: false,
    });
    expect(deps.llmService.generateAnswer).not.toHaveBeenCalled();
  });

  it('deduplicates exact duplicate sources while preserving distinct line ranges from the same file', async () => {
    const duplicate = makeChunk({
      chunkId: 'doc-1:chunk:0',
      filename: 'auth.ts',
      chunkIndex: 0,
      startLine: 1,
      endLine: 10,
      content: 'first chunk',
    });
    const sameFileOtherRange = makeChunk({
      chunkId: 'doc-1:chunk:1',
      filename: 'auth.ts',
      chunkIndex: 1,
      startLine: 9,
      endLine: 20,
      content: 'second chunk',
    });

    const deps = createMockDeps([duplicate, { ...duplicate }, sameFileOtherRange]);
    const service = new DefaultRagService(deps);

    const response = await service.answerQuestion('Explain auth.ts');

    expect(response.sources).toEqual([
      { sourceId: 1, filename: 'auth.ts', chunkIndex: 0, startLine: 1, endLine: 10 },
      { sourceId: 2, filename: 'auth.ts', chunkIndex: 1, startLine: 9, endLine: 20 },
    ]);

    const sentPrompt = vi.mocked(deps.llmService.generateAnswer).mock.calls[0]?.[0] ?? '';
    expect(sentPrompt).toContain('[Source 1]');
    expect(sentPrompt).toContain('[Source 2]');
    expect(sentPrompt).not.toContain('[Source 3]');
  });

  it('does not trust model text for source metadata', async () => {
    const deps = createMockDeps(
      [makeChunk({ filename: 'real.ts', chunkIndex: 2, startLine: 40, endLine: 55 })],
      'See fake.ts lines 999-1000 [1].',
    );
    const service = new DefaultRagService(deps);

    const response = await service.answerQuestion('Where is it defined?');

    expect(response.sources).toEqual([
      { sourceId: 1, filename: 'real.ts', chunkIndex: 2, startLine: 40, endLine: 55 },
    ]);
  });

  it('rejects empty or whitespace-only questions without calling retrieval or Gemini', async () => {
    const deps = createMockDeps();
    const service = new DefaultRagService(deps);

    await expect(service.answerQuestion('')).rejects.toThrow(/Question must not be empty/i);
    await expect(service.answerQuestion('   \n\t  ')).rejects.toThrow(/Question must not be empty/i);
    expect(deps.retrievalService.retrieve).not.toHaveBeenCalled();
    expect(deps.llmService.generateAnswer).not.toHaveBeenCalled();
  });

  it('propagates retrieval failures without calling Gemini', async () => {
    const deps = createMockDeps();
    vi.mocked(deps.retrievalService.retrieve).mockRejectedValueOnce(
      new AppError('ChromaDB unavailable', 502, 'VECTOR_STORE_ERROR'),
    );
    const service = new DefaultRagService(deps);

    await expect(service.answerQuestion('How does it work?')).rejects.toThrow(/ChromaDB unavailable/);
    expect(deps.llmService.generateAnswer).not.toHaveBeenCalled();
  });

  it('propagates Gemini generation failures', async () => {
    const deps = createMockDeps();
    vi.mocked(deps.llmService.generateAnswer).mockRejectedValueOnce(
      new AppError('Gemini generation failed', 502, 'LLM_ERROR'),
    );
    const service = new DefaultRagService(deps);

    await expect(service.answerQuestion('How does it work?')).rejects.toThrow(/Gemini generation failed/);
  });
});
