import { AppError } from '../utils/errors.js';
import type { ChromaConnectionManager } from './chromaClient.js';
import type {
  ChunkVectorInput,
  SimilarChunkRecord,
  StoredChunkRecord,
  StoredDocumentSummary,
  VectorRepository,
} from './types.js';

type RawChromaMetadata = Record<string, string | number | boolean | null> | null | undefined;

function mapToStoredChunkRecord(
  chunkId: string | undefined,
  content: string | null | undefined,
  metadata: RawChromaMetadata,
  fallbackIndex: number,
  fallbackDocumentId = '',
): StoredChunkRecord | null {
  if (!chunkId || typeof content !== 'string' || !metadata) {
    return null;
  }

  return {
    chunkId,
    documentId: String(metadata.documentId ?? fallbackDocumentId),
    filename: String(metadata.filename ?? ''),
    chunkIndex: Number(metadata.chunkIndex ?? fallbackIndex),
    startLine: Number(metadata.startLine ?? 1),
    endLine: Number(metadata.endLine ?? 1),
    content,
  };
}

function validateQueryEmbedding(queryEmbedding: number[]): void {
  if (!Array.isArray(queryEmbedding) || queryEmbedding.length === 0) {
    throw new AppError('queryEmbedding must be a non-empty array of numbers', 400, 'INVALID_EMBEDDING');
  }

  for (const value of queryEmbedding) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new AppError(
        'queryEmbedding must contain only finite numeric values',
        400,
        'INVALID_EMBEDDING',
      );
    }
  }
}

function validateTopK(topK: number): void {
  if (!Number.isInteger(topK) || topK < 1) {
    throw new AppError('topK must be a positive integer', 400, 'INVALID_TOP_K');
  }
}

export class ChromaDocumentRepository implements VectorRepository {
  private readonly connection: ChromaConnectionManager;

  constructor(connection: ChromaConnectionManager) {
    this.connection = connection;
  }

  async initialize(): Promise<void> {
    await this.connection.getCollection();
  }

  async healthCheck(): Promise<boolean> {
    return this.connection.healthCheck();
  }

  async addChunks(records: ChunkVectorInput[]): Promise<void> {
    if (records.length === 0) {
      return;
    }

    const collection = await this.connection.getCollection();

    const ids: string[] = [];
    const documents: string[] = [];
    const embeddings: number[][] = [];
    const metadatas: Array<Record<string, string | number | boolean>> = [];

    for (const record of records) {
      const { chunk, embedding } = record;
      if (!Array.isArray(embedding) || embedding.length === 0) {
        throw new AppError(
          `Cannot store chunk "${chunk.chunkId}" with an empty embedding vector`,
          400,
          'INVALID_EMBEDDING',
        );
      }

      ids.push(chunk.chunkId);
      documents.push(chunk.content);
      embeddings.push(embedding);
      metadatas.push({
        documentId: chunk.documentId,
        filename: chunk.filename,
        chunkIndex: chunk.chunkIndex,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
      });
    }

    try {
      await collection.add({
        ids,
        documents,
        embeddings,
        metadatas,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown ChromaDB write error';
      throw new AppError(`Failed to store document chunks in ChromaDB: ${detail}`, 502, 'VECTOR_STORE_ERROR');
    }
  }

  async getChunksByDocumentId(documentId: string): Promise<StoredChunkRecord[]> {
    if (documentId.trim().length === 0) {
      throw new AppError('documentId must not be empty', 400, 'INVALID_DOCUMENT_ID');
    }

    const collection = await this.connection.getCollection();

    let result;
    try {
      result = await collection.get({
        where: { documentId },
        include: ['documents', 'metadatas'],
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown ChromaDB read error';
      throw new AppError(
        `Failed to retrieve chunks for document "${documentId}": ${detail}`,
        502,
        'VECTOR_STORE_ERROR',
      );
    }

    const records: StoredChunkRecord[] = [];
    for (let i = 0; i < result.ids.length; i += 1) {
      const record = mapToStoredChunkRecord(
        result.ids[i],
        result.documents[i],
        result.metadatas[i],
        i,
        documentId,
      );
      if (record) {
        records.push(record);
      }
    }

    records.sort((a, b) => a.chunkIndex - b.chunkIndex);
    return records;
  }

  async listDocuments(): Promise<StoredDocumentSummary[]> {
    const collection = await this.connection.getCollection();

    let result;
    try {
      result = await collection.get({
        include: ['metadatas'],
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown ChromaDB read error';
      throw new AppError(
        `Failed to list stored documents from ChromaDB: ${detail}`,
        502,
        'VECTOR_STORE_ERROR',
      );
    }

    const metadatas = Array.isArray(result.metadatas) ? result.metadatas : [];
    const byDocumentId = new Map<string, StoredDocumentSummary>();

    for (const metadata of metadatas) {
      if (!metadata || typeof metadata !== 'object') {
        continue;
      }

      const rawId = metadata.documentId;
      if (typeof rawId !== 'string' || rawId.trim().length === 0) {
        continue;
      }

      const documentId = rawId.trim();
      const rawFilename = metadata.filename;
      const filename =
        typeof rawFilename === 'string' && rawFilename.trim().length > 0
          ? rawFilename.trim()
          : '';

      const existing = byDocumentId.get(documentId);
      if (existing) {
        existing.chunkCount += 1;
        if (existing.filename === 'unknown' && filename.length > 0) {
          existing.filename = filename;
        }
      } else {
        byDocumentId.set(documentId, {
          documentId,
          filename: filename.length > 0 ? filename : 'unknown',
          chunkCount: 1,
        });
      }
    }

    const documents = Array.from(byDocumentId.values());
    documents.sort((a, b) => {
      const byName = a.filename.localeCompare(b.filename);
      return byName !== 0 ? byName : a.documentId.localeCompare(b.documentId);
    });
    return documents;
  }

  async searchSimilar(queryEmbedding: number[], topK: number): Promise<SimilarChunkRecord[]> {
    validateQueryEmbedding(queryEmbedding);
    validateTopK(topK);

    const collection = await this.connection.getCollection();

    let totalChunks: number;
    try {
      totalChunks = await collection.count();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown ChromaDB count error';
      throw new AppError(`Failed to count chunks in ChromaDB: ${detail}`, 502, 'VECTOR_STORE_ERROR');
    }

    if (totalChunks === 0) {
      return [];
    }

    const nResults = Math.min(topK, totalChunks);

    let result;
    try {
      result = await collection.query({
        queryEmbeddings: [queryEmbedding],
        nResults,
        include: ['documents', 'metadatas', 'distances'],
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown ChromaDB query error';
      throw new AppError(`Failed to search similar chunks in ChromaDB: ${detail}`, 502, 'VECTOR_STORE_ERROR');
    }

    const ids = result.ids[0] ?? [];
    const documents = result.documents[0] ?? [];
    const metadatas = result.metadatas[0] ?? [];
    const distances = result.distances[0] ?? [];

    const records: SimilarChunkRecord[] = [];
    for (let i = 0; i < ids.length; i += 1) {
      const distance = distances[i];
      if (typeof distance !== 'number' || !Number.isFinite(distance)) {
        continue;
      }

      const base = mapToStoredChunkRecord(ids[i], documents[i], metadatas[i], i);
      if (!base) {
        continue;
      }

      // ChromaDB cosine distance is in [0, 2]; similarity = 1 - distance preserves [-1, 1].
      records.push({
        ...base,
        distance,
        similarity: 1 - distance,
      });
    }

    records.sort((a, b) => b.similarity - a.similarity);
    return records;
  }

  async deleteByDocumentId(documentId: string): Promise<void> {
    if (documentId.trim().length === 0) {
      return;
    }

    const collection = await this.connection.getCollection();
    try {
      await collection.delete({
        where: { documentId },
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown ChromaDB delete error';
      throw new AppError(
        `Failed to delete chunks for document "${documentId}": ${detail}`,
        502,
        'VECTOR_STORE_ERROR',
      );
    }
  }

  async countChunks(): Promise<number> {
    const collection = await this.connection.getCollection();
    try {
      return await collection.count();
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown ChromaDB count error';
      throw new AppError(`Failed to count chunks in ChromaDB: ${detail}`, 502, 'VECTOR_STORE_ERROR');
    }
  }
}
