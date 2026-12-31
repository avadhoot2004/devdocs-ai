import type { EmbeddingService } from '../embeddings/types.js';
import type { SimilarChunkRecord, VectorRepository } from '../vectorstore/types.js';

export type QueryTaskType = 'RETRIEVAL_QUERY' | 'CODE_RETRIEVAL_QUERY';

export const DEFAULT_TOP_K = 5;
export const MIN_TOP_K = 1;
export const MAX_TOP_K = 20;

export interface RetrievalOptions {
  topK?: number;
  minSimilarity?: number;
  taskType?: QueryTaskType;
}

export interface RetrievalDefaults {
  topK?: number;
  minSimilarity?: number;
}

export interface RetrievalDependencies {
  embeddingService: Pick<EmbeddingService, 'embedQuery'>;
  vectorRepository: Pick<VectorRepository, 'searchSimilar'>;
}

export interface RetrievalResult {
  query: string;
  results: SimilarChunkRecord[];
  totalFound: number;
}

export interface RetrievalService {
  retrieve(query: string, options?: RetrievalOptions): Promise<RetrievalResult>;
}
