import type { DocumentChunk } from '../ingestion/types.js';

export const CHROMA_COLLECTION_NAME = 'devdocs';

export interface ChromaConnectionConfig {
  host: string;
  port: number;
  collectionName?: string;
}

export interface StoredChunkMetadata {
  documentId: string;
  filename: string;
  chunkIndex: number;
  startLine: number;
  endLine: number;
}

export interface StoredChunkRecord extends StoredChunkMetadata {
  chunkId: string;
  content: string;
}

export interface StoredDocumentSummary {
  documentId: string;
  filename: string;
  chunkCount: number;
}

export interface SimilarChunkRecord extends StoredChunkRecord {
  distance: number;
  similarity: number;
}

export interface ChunkVectorInput {
  chunk: DocumentChunk;
  embedding: number[];
}

export interface VectorRepository {
  initialize(): Promise<void>;
  healthCheck(): Promise<boolean>;
  addChunks(records: ChunkVectorInput[]): Promise<void>;
  getChunksByDocumentId(documentId: string): Promise<StoredChunkRecord[]>;
  listDocuments(): Promise<StoredDocumentSummary[]>;
  searchSimilar(queryEmbedding: number[], topK: number): Promise<SimilarChunkRecord[]>;
  deleteByDocumentId(documentId: string): Promise<void>;
  countChunks(): Promise<number>;
}
