export const SUPPORTED_EXTENSIONS = ['.ts', '.js', '.md', '.txt'] as const;
export type SupportedExtension = (typeof SUPPORTED_EXTENSIONS)[number];

export const UPLOAD_LIMITS = {
  maxFileSizeBytes: 2 * 1024 * 1024, // 2 MB per file
  maxFilesPerRequest: 10,
} as const;

export const DEFAULT_CHUNKING_OPTIONS = {
  chunkSize: 1200,
  overlap: 200,
} as const;

export interface UploadedFileInput {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

export interface ValidatedFile {
  filename: string;
  extension: SupportedExtension;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

export interface ChunkingOptions {
  chunkSize?: number;
  overlap?: number;
}

export interface TextChunk {
  chunkIndex: number;
  content: string;
  startLine: number;
  endLine: number;
}

export interface DocumentChunkMetadata {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  startLine: number;
  endLine: number;
}

export interface DocumentChunk extends DocumentChunkMetadata {
  content: string;
}

export interface IngestedDocument {
  documentId: string;
  filename: string;
  extension: SupportedExtension;
  totalCharacters: number;
  chunkCount: number;
  chunks: DocumentChunk[];
}
