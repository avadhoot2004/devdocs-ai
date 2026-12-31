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

export interface ChunkVectorInput {
  chunk: DocumentChunk;
  embedding: number[];
}

export interface VectorRepository {
  initialize(): Promise<void>;
  healthCheck(): Promise<boolean>;
  addChunks(records: ChunkVectorInput[]): Promise<void>;
  getChunksByDocumentId(documentId: string): Promise<StoredChunkRecord[]>;
  deleteByDocumentId(documentId: string): Promise<void>;
  countChunks(): Promise<number>;
}
