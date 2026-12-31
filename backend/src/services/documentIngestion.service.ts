import { randomUUID } from 'node:crypto';
import type { EmbeddingService } from '../embeddings/types.js';
import { chunkText } from '../ingestion/chunker.js';
import { validateUploadedFile } from '../ingestion/fileValidator.js';
import { extractText } from '../ingestion/textExtractor.js';
import type {
  ChunkingOptions,
  DocumentChunk,
  IngestedDocument,
  UploadedFileInput,
} from '../ingestion/types.js';
import type { ChunkVectorInput, VectorRepository } from '../vectorstore/types.js';

export interface StoredDocumentResult extends IngestedDocument {
  storageStatus: 'stored';
}

export interface IngestionPipelineDependencies {
  embeddingService: EmbeddingService;
  vectorRepository: VectorRepository;
}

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

/**
 * Full Phase 3 ingestion pipeline:
 * 1. Validate, extract, and chunk all files before calling external APIs.
 * 2. Generate embeddings for all chunks via GeminiEmbeddingClient.
 * 3. Persist chunks + embeddings in ChromaDB per document.
 * 4. Roll back any already-stored documents if a later write fails.
 */
export async function ingestAndStoreDocuments(
  files: UploadedFileInput[],
  deps: IngestionPipelineDependencies,
  options?: ChunkingOptions,
): Promise<StoredDocumentResult[]> {
  const documents = ingestDocuments(files, options);
  const allChunks = documents.flatMap((doc) => doc.chunks);

  const embeddings = await deps.embeddingService.embedDocuments(
    allChunks.map((chunk) => chunk.content),
  );

  const storedDocumentIds: string[] = [];
  let embeddingOffset = 0;

  try {
    for (const doc of documents) {
      const records: ChunkVectorInput[] = doc.chunks.map((chunk, index) => {
        const embedding = embeddings[embeddingOffset + index];
        if (!embedding) {
          throw new Error(`Missing embedding vector for chunk "${chunk.chunkId}"`);
        }
        return { chunk, embedding };
      });

      embeddingOffset += doc.chunks.length;
      await deps.vectorRepository.addChunks(records);
      storedDocumentIds.push(doc.documentId);
    }
  } catch (error) {
    // Best-effort rollback so multi-file failures do not leave orphaned partial records.
    for (const documentId of storedDocumentIds) {
      try {
        await deps.vectorRepository.deleteByDocumentId(documentId);
      } catch {
        // Preserve original failure as the primary error surfaced to the caller.
      }
    }
    throw error;
  }

  return documents.map((doc) => ({
    ...doc,
    storageStatus: 'stored',
  }));
}
