import { describe, expect, it, vi } from 'vitest';
import {
  ChromaConnectionManager,
  type ChromaClientLike,
  type ChromaCollectionLike,
} from '../src/vectorstore/chromaClient.js';
import { ChromaDocumentRepository } from '../src/vectorstore/documentRepository.js';
import { CHROMA_COLLECTION_NAME } from '../src/vectorstore/types.js';

function createFakeChroma() {
  const store = new Map<
    string,
    {
      document: string;
      embedding: number[];
      metadata: Record<string, string | number | boolean>;
    }
  >();

  const collection: ChromaCollectionLike = {
    add: vi.fn(async ({ ids, documents, embeddings, metadatas }) => {
      ids.forEach((id, i) => {
        store.set(id, {
          document: documents[i]!,
          embedding: embeddings[i]!,
          metadata: metadatas[i]!,
        });
      });
    }),
    get: vi.fn(async ({ where }) => {
      const ids: string[] = [];
      const documents: Array<string | null> = [];
      const metadatas: Array<Record<string, string | number | boolean | null> | null> = [];

      for (const [id, entry] of store.entries()) {
        if (!where || Object.entries(where).every(([k, v]) => entry.metadata[k] === v)) {
          ids.push(id);
          documents.push(entry.document);
          metadatas.push(entry.metadata);
        }
      }

      return { ids, documents, metadatas };
    }),
    delete: vi.fn(async ({ where }) => {
      for (const [id, entry] of Array.from(store.entries())) {
        if (where && Object.entries(where).every(([k, v]) => entry.metadata[k] === v)) {
          store.delete(id);
        }
      }
    }),
    count: vi.fn(async () => store.size),
  };

  const client: ChromaClientLike = {
    heartbeat: vi.fn(async () => Date.now()),
    getOrCreateCollection: vi.fn(async () => collection),
  };

  return { client, collection, store };
}

describe('ChromaDocumentRepository', () => {
  it('initializes the devdocs collection with cosine space and no default embedding function', async () => {
    const { client } = createFakeChroma();
    const manager = new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client);
    const repo = new ChromaDocumentRepository(manager);

    await repo.initialize();

    expect(client.getOrCreateCollection).toHaveBeenCalledWith({
      name: CHROMA_COLLECTION_NAME,
      embeddingFunction: null,
      metadata: { 'hnsw:space': 'cosine' },
    });
  });

  it('stores chunks with scalar metadata, retrieves them ordered by chunkIndex, and counts them', async () => {
    const { client } = createFakeChroma();
    const repo = new ChromaDocumentRepository(
      new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
    );

    await repo.addChunks([
      {
        chunk: {
          chunkId: 'doc-1:chunk:1',
          documentId: 'doc-1',
          filename: 'guide.md',
          chunkIndex: 1,
          content: 'second chunk',
          startLine: 11,
          endLine: 20,
        },
        embedding: [0.1, 0.2, 0.3],
      },
      {
        chunk: {
          chunkId: 'doc-1:chunk:0',
          documentId: 'doc-1',
          filename: 'guide.md',
          chunkIndex: 0,
          content: 'first chunk',
          startLine: 1,
          endLine: 12,
        },
        embedding: [0.4, 0.5, 0.6],
      },
    ]);

    expect(await repo.countChunks()).toBe(2);

    const records = await repo.getChunksByDocumentId('doc-1');
    expect(records).toEqual([
      {
        chunkId: 'doc-1:chunk:0',
        documentId: 'doc-1',
        filename: 'guide.md',
        chunkIndex: 0,
        startLine: 1,
        endLine: 12,
        content: 'first chunk',
      },
      {
        chunkId: 'doc-1:chunk:1',
        documentId: 'doc-1',
        filename: 'guide.md',
        chunkIndex: 1,
        startLine: 11,
        endLine: 20,
        content: 'second chunk',
      },
    ]);
  });

  it('deletes stored chunks by documentId', async () => {
    const { client } = createFakeChroma();
    const repo = new ChromaDocumentRepository(
      new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
    );

    await repo.addChunks([
      {
        chunk: {
          chunkId: 'doc-a:chunk:0',
          documentId: 'doc-a',
          filename: 'a.ts',
          chunkIndex: 0,
          content: 'alpha',
          startLine: 1,
          endLine: 1,
        },
        embedding: [1, 0],
      },
      {
        chunk: {
          chunkId: 'doc-b:chunk:0',
          documentId: 'doc-b',
          filename: 'b.ts',
          chunkIndex: 0,
          content: 'beta',
          startLine: 1,
          endLine: 1,
        },
        embedding: [0, 1],
      },
    ]);

    await repo.deleteByDocumentId('doc-a');

    expect(await repo.countChunks()).toBe(1);
    expect(await repo.getChunksByDocumentId('doc-a')).toEqual([]);
    expect(await repo.getChunksByDocumentId('doc-b')).toHaveLength(1);
  });

  it('reports healthCheck status accurately', async () => {
    const { client } = createFakeChroma();
    const repo = new ChromaDocumentRepository(
      new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
    );

    expect(await repo.healthCheck()).toBe(true);

    vi.mocked(client.heartbeat).mockRejectedValueOnce(new Error('connection refused'));
    expect(await repo.healthCheck()).toBe(false);
  });
});
