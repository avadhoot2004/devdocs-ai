export interface DocumentChunk {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  content: string;
  startLine: number;
  endLine: number;
}

export interface UploadedDocument {
  documentId: string;
  filename: string;
  extension: '.ts' | '.js' | '.md' | '.txt';
  totalCharacters: number;
  chunkCount: number;
  chunks: DocumentChunk[];
  storageStatus: 'stored';
}

export interface UploadResponse {
  status: 'ok';
  count: number;
  documents: UploadedDocument[];
}

export interface DocumentSummary {
  documentId: string;
  filename: string;
  chunkCount: number;
}

export interface DocumentListResponse {
  status: 'ok';
  count: number;
  documents: DocumentSummary[];
}

export interface StoredChunksResponse {
  status: 'ok';
  documentId: string;
  chunkCount: number;
  chunks: DocumentChunk[];
}
