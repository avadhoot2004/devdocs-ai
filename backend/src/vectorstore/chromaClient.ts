import { ChromaClient, type Collection } from 'chromadb';
import { AppError } from '../utils/errors.js';
import { CHROMA_COLLECTION_NAME, type ChromaConnectionConfig } from './types.js';

export interface ChromaCollectionLike {
  add(params: {
    ids: string[];
    documents: string[];
    embeddings: number[][];
    metadatas: Array<Record<string, string | number | boolean>>;
  }): Promise<void>;
  get(params: {
    where?: Record<string, string | number | boolean>;
    include?: Array<'documents' | 'metadatas'>;
  }): Promise<{
    ids: string[];
    documents: Array<string | null>;
    metadatas: Array<Record<string, string | number | boolean | null> | null>;
  }>;
  query(params: {
    queryEmbeddings: number[][];
    nResults?: number;
    include?: Array<'documents' | 'metadatas' | 'distances'>;
  }): Promise<{
    ids: string[][];
    documents: Array<Array<string | null>>;
    metadatas: Array<Array<Record<string, string | number | boolean | null> | null>>;
    distances: Array<Array<number | null>>;
  }>;
  delete(params: { where?: Record<string, string | number | boolean> }): Promise<void>;
  count(): Promise<number>;
}

export interface ChromaClientLike {
  heartbeat(): Promise<number>;
  getOrCreateCollection(params: {
    name: string;
    embeddingFunction: null;
    metadata: { 'hnsw:space': 'cosine' };
  }): Promise<ChromaCollectionLike>;
}

export class ChromaConnectionManager {
  private readonly host: string;
  private readonly port: number;
  private readonly collectionName: string;
  private readonly client: ChromaClientLike;
  private collectionPromise?: Promise<ChromaCollectionLike>;

  constructor(config: ChromaConnectionConfig, injectedClient?: ChromaClientLike) {
    this.host = config.host;
    this.port = config.port;
    this.collectionName = config.collectionName ?? CHROMA_COLLECTION_NAME;
    this.client =
      injectedClient ??
      (new ChromaClient({
        host: this.host,
        port: this.port,
        ssl: false,
      }) as unknown as ChromaClientLike);
  }

  getCollectionName(): string {
    return this.collectionName;
  }

  async healthCheck(): Promise<boolean> {
    try {
      const timestamp = await this.client.heartbeat();
      return typeof timestamp === 'number' && Number.isFinite(timestamp);
    } catch {
      return false;
    }
  }

  async getCollection(): Promise<ChromaCollectionLike> {
    if (!this.collectionPromise) {
      this.collectionPromise = this.client
        .getOrCreateCollection({
          name: this.collectionName,
          embeddingFunction: null,
          metadata: { 'hnsw:space': 'cosine' },
        })
        .catch((error: unknown) => {
          this.collectionPromise = undefined;
          const detail = error instanceof Error ? error.message : 'Unknown ChromaDB connection error';
          throw new AppError(
            `Failed to initialize ChromaDB collection "${this.collectionName}" at ${this.host}:${this.port}: ${detail}`,
            503,
            'VECTOR_STORE_UNAVAILABLE',
          );
        });
    }

    return this.collectionPromise;
  }
}

export type { Collection };
