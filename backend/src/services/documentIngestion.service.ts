import { randomUUID } from 'node:crypto';
import { chunkText } from '../ingestion/chunker.js';
import { validateUploadedFile } from '../ingestion/fileValidator.js';
import { extractText } from '../ingestion/textExtractor.js';
import type {
  ChunkingOptions,
  DocumentChunk,
  IngestedDocument,
  UploadedFileInput,
} from '../ingestion/types.js';

export function ingestDocument(
  file: UploadedFileInput,
  options?: ChunkingOptions,
): IngestedDocument {
  const validated = validateUploadedFile(file);
  const extractedText = extractText(validated.buffer, validated.filename);
  const rawChunks = chunkText(extractedText, options);

  const documentId = randomUUID();
  const chunks: DocumentChunk[] = rawChunks.map((chunk) => ({
    chunkId: `${documentId}:chunk:${chunk.chunkIndex}`,
    documentId,
    filename: validated.filename,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    startLine: chunk.startLine,
    endLine: chunk.endLine,
  }));

  return {
    documentId,
    filename: validated.filename,
    extension: validated.extension,
    totalCharacters: extractedText.length,
    chunkCount: chunks.length,
    chunks,
  };
}

export function ingestDocuments(
  files: UploadedFileInput[],
  options?: ChunkingOptions,
): IngestedDocument[] {
  return files.map((file) => ingestDocument(file, options));
}
