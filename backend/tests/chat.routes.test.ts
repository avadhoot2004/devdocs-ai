import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { INSUFFICIENT_CONTEXT_ANSWER, type RagResponse, type RagService } from '../src/services/rag.service.js';
import { AppError } from '../src/utils/errors.js';

function createTestApp(ragService: Pick<RagService, 'answerQuestion'>) {
  return createApp(
    { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
    { ragService },
  );
}

describe('POST /api/chat', () => {
  it('returns 200 with RagResponse on a valid question', async () => {
    const mockResponse: RagResponse = {
      question: 'How does authentication work?',
      answer: 'Tokens are validated by verifyToken [1].',
      sources: [
        { sourceId: 1, filename: 'auth.ts', chunkIndex: 0, startLine: 10, endLine: 25 },
      ],
      hasSufficientContext: true,
    };
    const ragService = {
      answerQuestion: vi.fn(async () => mockResponse),
    };
    const app = createTestApp(ragService);

    const response = await request(app)
      .post('/api/chat')
      .send({ question: '  How does authentication work?  ' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(mockResponse);
    expect(ragService.answerQuestion).toHaveBeenCalledWith(
      'How does authentication work?',
      undefined,
    );
  });

  it('forwards topK and minSimilarity retrieval options', async () => {
    const ragService = {
      answerQuestion: vi.fn(async () => ({
        question: 'Explain chunking',
        answer: 'Chunking splits on line boundaries [1].',
        sources: [],
        hasSufficientContext: true,
      })),
    };
    const app = createTestApp(ragService);

    const response = await request(app)
      .post('/api/chat')
      .send({ question: 'Explain chunking', topK: 4, minSimilarity: 0.45 });

    expect(response.status).toBe(200);
    expect(ragService.answerQuestion).toHaveBeenCalledWith('Explain chunking', {
      topK: 4,
      minSimilarity: 0.45,
    });
  });

  it('returns insufficient context response gracefully when no chunks match', async () => {
    const ragService = {
      answerQuestion: vi.fn(async () => ({
        question: 'Unknown topic?',
        answer: INSUFFICIENT_CONTEXT_ANSWER,
        sources: [],
        hasSufficientContext: false,
      })),
    };
    const app = createTestApp(ragService);

    const response = await request(app).post('/api/chat').send({ question: 'Unknown topic?' });

    expect(response.status).toBe(200);
    expect(response.body.hasSufficientContext).toBe(false);
    expect(response.body.sources).toEqual([]);
    expect(response.body.answer).toBe(INSUFFICIENT_CONTEXT_ANSWER);
  });

  it('rejects missing question with 400 VALIDATION_ERROR', async () => {
    const ragService = { answerQuestion: vi.fn() };
    const app = createTestApp(ragService);

    const response = await request(app).post('/api/chat').send({});

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(ragService.answerQuestion).not.toHaveBeenCalled();
  });

  it('rejects empty or whitespace-only question with 400 VALIDATION_ERROR', async () => {
    const ragService = { answerQuestion: vi.fn() };
    const app = createTestApp(ragService);

    const response = await request(app).post('/api/chat').send({ question: '   ' });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(ragService.answerQuestion).not.toHaveBeenCalled();
  });

  it('rejects invalid topK values with 400 VALIDATION_ERROR', async () => {
    const ragService = { answerQuestion: vi.fn() };
    const app = createTestApp(ragService);

    const low = await request(app).post('/api/chat').send({ question: 'test', topK: 0 });
    const high = await request(app).post('/api/chat').send({ question: 'test', topK: 25 });
    const float = await request(app).post('/api/chat').send({ question: 'test', topK: 2.5 });

    expect(low.status).toBe(400);
    expect(high.status).toBe(400);
    expect(float.status).toBe(400);
    expect(ragService.answerQuestion).not.toHaveBeenCalled();
  });

  it('rejects invalid minSimilarity values with 400 VALIDATION_ERROR', async () => {
    const ragService = { answerQuestion: vi.fn() };
    const app = createTestApp(ragService);

    const tooLow = await request(app)
      .post('/api/chat')
      .send({ question: 'test', minSimilarity: -1.5 });
    const tooHigh = await request(app)
      .post('/api/chat')
      .send({ question: 'test', minSimilarity: 1.5 });

    expect(tooLow.status).toBe(400);
    expect(tooHigh.status).toBe(400);
    expect(ragService.answerQuestion).not.toHaveBeenCalled();
  });

  it('delegates service errors to centralized error handler', async () => {
    const ragService = {
      answerQuestion: vi.fn(async () => {
        throw new AppError('Gemini API unavailable', 502, 'LLM_ERROR');
      }),
    };
    const app = createTestApp(ragService);

    const response = await request(app).post('/api/chat').send({ question: 'How does it work?' });

    expect(response.status).toBe(502);
    expect(response.body).toEqual({
      status: 'error',
      code: 'LLM_ERROR',
      message: 'Gemini API unavailable',
    });
  });
});
