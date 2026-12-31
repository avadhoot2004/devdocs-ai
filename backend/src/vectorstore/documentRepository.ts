import { AppError } from '../utils/errors.js';
import type { ChromaConnectionManager } from './chromaClient.js';
import type {
  ChunkVectorInput,
  StoredChunkRecord,
  VectorRepository,
} from './types.js';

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
      const chunkId = result.ids[i];
      const content = result.documents[i];
      const metadata = result.metadatas[i];

      if (!chunkId || typeof content !== 'string' || !metadata) {
        continue;
      }

      records.push({
        chunkId,
        documentId: String(metadata.documentId ?? documentId),
        filename: String(metadata.filename ?? ''),
        chunkIndex: Number(metadata.chunkIndex ?? i),
        startLine: Number(metadata.startLine ?? 1),
        endLine: Number(metadata.endLine ?? 1),
        content,
      });
    }

    records.sort((a, b) => a.chunkIndex - b.chunkIndex);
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
