export type QueryTaskType = 'RETRIEVAL_QUERY' | 'CODE_RETRIEVAL_QUERY';

export interface SearchRequest {
  query: string;
  topK?: number;
  minSimilarity?: number;
  taskType?: QueryTaskType;
}

export interface SimilarChunk {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  content: string;
  startLine: number;
  endLine: number;
  distance: number;
  similarity: number;
}

export interface SearchResponse {
  query: string;
  results: SimilarChunk[];
  totalFound: number;
}
