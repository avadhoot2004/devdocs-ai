import { Router } from 'express';
import { z } from 'zod/v3';
import {
  MAX_TOP_K,
  MIN_TOP_K,
  type RetrievalOptions,
  type RetrievalService,
} from '../retrieval/types.js';
import { AppError } from '../utils/errors.js';

const searchRequestSchema = z.object({
  query: z
    .string({ required_error: 'query is required' })
    .trim()
    .min(1, 'query must not be empty'),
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
  taskType: z.enum(['RETRIEVAL_QUERY', 'CODE_RETRIEVAL_QUERY']).optional(),
});

export function createSearchRouter(retrievalService: Pick<RetrievalService, 'retrieve'>): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const parsed = searchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; ');
      throw new AppError(`Invalid search request: ${details}`, 400, 'VALIDATION_ERROR');
    }

    const { query, topK, minSimilarity, taskType } = parsed.data;
    const options: RetrievalOptions = {};
    if (topK !== undefined) {
      options.topK = topK;
    }
    if (minSimilarity !== undefined) {
      options.minSimilarity = minSimilarity;
    }
    if (taskType !== undefined) {
      options.taskType = taskType;
    }

    const result = await retrievalService.retrieve(
      query,
      Object.keys(options).length > 0 ? options : undefined,
    );

    res.status(200).json(result);
  });

  return router;
}
