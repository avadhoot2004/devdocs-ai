export type EmbeddingTaskType =
  | 'RETRIEVAL_DOCUMENT'
  | 'RETRIEVAL_QUERY'
  | 'CODE_RETRIEVAL_QUERY';

export interface EmbeddingClientConfig {
  apiKey?: string;
  model: string;
  dimensions: number;
  batchSize?: number;
  timeoutMs?: number;
}

export interface EmbeddingService {
  embedDocuments(texts: string[]): Promise<number[][]>;
  embedQuery(text: string, taskType?: 'RETRIEVAL_QUERY' | 'CODE_RETRIEVAL_QUERY'): Promise<number[]>;
}

/**
 * Minimal subset of @google/genai used by GeminiEmbeddingClient.
 * Keeping this interface narrow makes unit testing straightforward without
 * mocking the entire SDK surface.
 */
export interface EmbedContentApi {
  embedContent(params: {
    model: string;
    contents: string[];
    config: {
      taskType: EmbeddingTaskType;
      outputDimensionality: number;
      abortSignal?: AbortSignal;
    };
  }): Promise<{
    embeddings?: Array<{ values?: number[] }>;
  }>;
}
