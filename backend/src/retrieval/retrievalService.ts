import { AppError } from '../utils/errors.js';
import {
  DEFAULT_TOP_K,
  MAX_TOP_K,
  MIN_TOP_K,
  type QueryTaskType,
  type RetrievalDefaults,
  type RetrievalDependencies,
  type RetrievalOptions,
  type RetrievalResult,
  type RetrievalService,
} from './types.js';

function validateQuery(query: string): string {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    throw new AppError('Search query must not be empty', 400, 'INVALID_QUERY');
  }
  return trimmed;
}

function validateTopK(topK: number): number {
  if (!Number.isInteger(topK) || topK < MIN_TOP_K || topK > MAX_TOP_K) {
    throw new AppError(
      `topK must be an integer between ${MIN_TOP_K} and ${MAX_TOP_K}`,
      400,
      'INVALID_TOP_K',
    );
  }
  return topK;
}

function validateMinSimilarity(minSimilarity: number | undefined): number | undefined {
  if (minSimilarity === undefined) {
    return undefined;
  }

  if (typeof minSimilarity !== 'number' || !Number.isFinite(minSimilarity) || minSimilarity < -1 || minSimilarity > 1) {
    throw new AppError(
      'minSimilarity must be a finite number between -1 and 1',
      400,
      'INVALID_SIMILARITY_THRESHOLD',
    );
  }

  return minSimilarity;
}

export class SemanticRetrievalService implements RetrievalService {
  private readonly embeddingService: RetrievalDependencies['embeddingService'];
  private readonly vectorRepository: RetrievalDependencies['vectorRepository'];
  private readonly defaultTopK: number;
  private readonly defaultMinSimilarity?: number;

  constructor(deps: RetrievalDependencies, defaults?: RetrievalDefaults) {
    this.embeddingService = deps.embeddingService;
    this.vectorRepository = deps.vectorRepository;
    this.defaultTopK = validateTopK(defaults?.topK ?? DEFAULT_TOP_K);
    this.defaultMinSimilarity = validateMinSimilarity(defaults?.minSimilarity);
  }

  async retrieve(query: string, options?: RetrievalOptions): Promise<RetrievalResult> {
    const normalizedQuery = validateQuery(query);
    const topK = validateTopK(options?.topK ?? this.defaultTopK);
    const minSimilarity = validateMinSimilarity(
      options?.minSimilarity !== undefined ? options.minSimilarity : this.defaultMinSimilarity,
    );
    const taskType: QueryTaskType = options?.taskType ?? 'RETRIEVAL_QUERY';

    const queryEmbedding = await this.embeddingService.embedQuery(normalizedQuery, taskType);
    const matches = await this.vectorRepository.searchSimilar(queryEmbedding, topK);

    const filtered =
      minSimilarity !== undefined
        ? matches.filter((match) => match.similarity >= minSimilarity)
        : matches;

    const results = [...filtered].sort((a, b) => b.similarity - a.similarity);

    return {
      query: normalizedQuery,
      results,
      totalFound: results.length,
    };
  }
}
