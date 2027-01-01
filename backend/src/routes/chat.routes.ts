import { Router } from 'express';
import { z } from 'zod/v3';
import { MAX_TOP_K, MIN_TOP_K, type RetrievalOptions } from '../retrieval/types.js';
import type { RagService } from '../services/rag.service.js';
import { AppError } from '../utils/errors.js';

const chatRequestSchema = z.object({
  question: z
    .string({ required_error: 'question is required' })
    .trim()
    .min(1, 'question must not be empty'),
  topK: z
    .number()
    .int(`topK must be an integer between ${MIN_TOP_K} and ${MAX_TOP_K}`)
    .min(MIN_TOP_K, `topK must be an integer between ${MIN_TOP_K} and ${MAX_TOP_K}`)
    .max(MAX_TOP_K, `topK must be an integer between ${MIN_TOP_K} and ${MAX_TOP_K}`)
    .optional(),
  minSimilarity: z
    .number()
    .finite('minSimilarity must be a finite number between -1 and 1')
    .min(-1, 'minSimilarity must be a finite number between -1 and 1')
    .max(1, 'minSimilarity must be a finite number between -1 and 1')
    .optional(),
});

export function createChatRouter(ragService: Pick<RagService, 'answerQuestion'>): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; ');
      throw new AppError(`Invalid chat request: ${details}`, 400, 'VALIDATION_ERROR');
    }

    const { question, topK, minSimilarity } = parsed.data;
    const options: RetrievalOptions = {};
    if (topK !== undefined) {
      options.topK = topK;
    }
    if (minSimilarity !== undefined) {
      options.minSimilarity = minSimilarity;
    }

    const response = await ragService.answerQuestion(
      question,
      Object.keys(options).length > 0 ? options : undefined,
    );

    res.status(200).json(response);
  });

  return router;
}
