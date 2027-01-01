import { GoogleGenAI } from '@google/genai';
import { AppError } from '../utils/errors.js';
import type {
  EmbedContentApi,
  EmbeddingClientConfig,
  EmbeddingService,
  EmbeddingTaskType,
} from './types.js';

const DEFAULT_BATCH_SIZE = 32;
const MAX_MODEL_DIMENSIONS = 3072;
export const DEFAULT_EMBEDDING_TIMEOUT_MS = 60_000;

/**
 * gemini-embedding-001 vectors below 3,072 dimensions are truncated via MRL
 * and should be L2-normalized before storing/querying in a cosine index.
 */
export function l2Normalize(vector: number[]): number[] {
  let sumSquares = 0;
  for (const value of vector) {
    sumSquares += value * value;
  }
  const norm = Math.sqrt(sumSquares);
  if (norm === 0) {
    throw new AppError('Received zero-norm embedding vector from Gemini API', 502, 'EMBEDDING_ERROR');
  }
  return vector.map((value) => value / norm);
}

function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : 'Unknown embedding API failure';
  // Redact any accidental API key query params or bearer tokens in SDK errors.
  return raw.replace(/key=[^&\s]+/gi, 'key=[REDACTED]').replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]');
}

export class GeminiEmbeddingClient implements EmbeddingService {
  private readonly model: string;
  private readonly dimensions: number;
  private readonly batchSize: number;
  private readonly timeoutMs: number;
  private readonly apiKey?: string;
  private readonly injectedApi?: EmbedContentApi;
  private sdkClient?: GoogleGenAI;

  constructor(config: EmbeddingClientConfig, injectedApi?: EmbedContentApi) {
    if (!Number.isInteger(config.dimensions) || config.dimensions < 1 || config.dimensions > MAX_MODEL_DIMENSIONS) {
      throw new Error(`EMBEDDING_DIMENSIONS must be an integer between 1 and ${MAX_MODEL_DIMENSIONS}`);
    }

    const batchSize = config.batchSize ?? DEFAULT_BATCH_SIZE;
    if (!Number.isInteger(batchSize) || batchSize < 1) {
      throw new Error('batchSize must be a positive integer');
    }

    const timeoutMs = config.timeoutMs ?? DEFAULT_EMBEDDING_TIMEOUT_MS;
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
      throw new Error('GEMINI_TIMEOUT_MS must be a positive integer');
    }

    this.apiKey = config.apiKey;
    this.model = config.model;
    this.dimensions = config.dimensions;
    this.batchSize = batchSize;
    this.timeoutMs = timeoutMs;
    this.injectedApi = injectedApi;
  }

  private getApi(): EmbedContentApi {
    if (this.injectedApi) {
      return this.injectedApi;
    }

    if (!this.apiKey) {
      throw new AppError(
        'GEMINI_API_KEY is not configured. Set it in backend/.env to generate embeddings.',
        500,
        'EMBEDDING_CONFIG_ERROR',
      );
    }

    if (!this.sdkClient) {
      this.sdkClient = new GoogleGenAI({ apiKey: this.apiKey });
    }

    return this.sdkClient.models;
  }

  private validateAndNormalize(vector: number[] | undefined, index: number): number[] {
    if (!Array.isArray(vector) || vector.length !== this.dimensions) {
      const actual = Array.isArray(vector) ? vector.length : 'missing';
      throw new AppError(
        `Embedding response at index ${index} has invalid dimension: expected ${this.dimensions}, received ${actual}`,
        502,
        'EMBEDDING_ERROR',
      );
    }

    for (const value of vector) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new AppError(
          `Embedding response at index ${index} contains non-finite values`,
          502,
          'EMBEDDING_ERROR',
        );
      }
    }

    return this.dimensions < MAX_MODEL_DIMENSIONS ? l2Normalize(vector) : vector;
  }

  private async embedBatch(texts: string[], taskType: EmbeddingTaskType): Promise<number[][]> {
    const api = this.getApi();
    const controller = new AbortController();
    let didTimeout = false;

    const timeoutHandle = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, this.timeoutMs);

    let response: { embeddings?: Array<{ values?: number[] }> };
    try {
      response = await api.embedContent({
        model: this.model,
        contents: texts,
        config: {
          taskType,
          outputDimensionality: this.dimensions,
          abortSignal: controller.signal,
        },
      });
    } catch (error) {
      if (didTimeout) {
        throw new AppError(
          'Gemini embedding request timed out. Please try again.',
          504,
          'EMBEDDING_TIMEOUT',
        );
      }
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        `Failed to generate embeddings via Gemini API: ${sanitizeErrorMessage(error)}`,
        502,
        'EMBEDDING_ERROR',
      );
    } finally {
      clearTimeout(timeoutHandle);
    }

    const embeddings = response.embeddings;
    if (!Array.isArray(embeddings) || embeddings.length !== texts.length) {
      const actual = Array.isArray(embeddings) ? embeddings.length : 0;
      throw new AppError(
        `Embedding count mismatch: sent ${texts.length} input(s), received ${actual} vector(s)`,
        502,
        'EMBEDDING_ERROR',
      );
    }

    return embeddings.map((entry, index) => this.validateAndNormalize(entry.values, index));
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      throw new AppError('Cannot generate embeddings for an empty input list', 400, 'EMPTY_INPUT');
    }

    for (let i = 0; i < texts.length; i += 1) {
      const item = texts[i];
      if (typeof item !== 'string' || item.trim().length === 0) {
        throw new AppError(
          `Cannot generate embedding for empty text at index ${i}`,
          400,
          'EMPTY_INPUT',
        );
      }
    }

    const results: number[][] = [];
    for (let offset = 0; offset < texts.length; offset += this.batchSize) {
      const batch = texts.slice(offset, offset + this.batchSize);
      const vectors = await this.embedBatch(batch, 'RETRIEVAL_DOCUMENT');
      results.push(...vectors);
    }

    return results;
  }

  async embedQuery(
    text: string,
    taskType: 'RETRIEVAL_QUERY' | 'CODE_RETRIEVAL_QUERY' = 'RETRIEVAL_QUERY',
  ): Promise<number[]> {
    if (text.trim().length === 0) {
      throw new AppError('Cannot generate embedding for an empty query', 400, 'EMPTY_INPUT');
    }

    const [vector] = await this.embedBatch([text], taskType);
    if (!vector) {
      throw new AppError('Gemini API returned no embedding vector for query', 502, 'EMBEDDING_ERROR');
    }
    return vector;
  }
}
