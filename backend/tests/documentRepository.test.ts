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
    query: vi.fn(async ({ queryEmbeddings, nResults = store.size }) => {
      const query = queryEmbeddings[0] ?? [];
      const scored = Array.from(store.entries()).map(([id, entry]) => {
        const dot = entry.embedding.reduce((sum, val, idx) => sum + val * (query[idx] ?? 0), 0);
        const normA = Math.sqrt(entry.embedding.reduce((sum, val) => sum + val * val, 0));
        const normB = Math.sqrt(query.reduce((sum, val) => sum + val * val, 0));
        const cosineSim = normA === 0 || normB === 0 ? 0 : dot / (normA * normB);
        const distance = 1 - cosineSim;
        return { id, entry, distance };
      });

      const limited = scored.slice(0, nResults);
      return {
        ids: [limited.map((item) => item.id)],
        documents: [limited.map((item) => item.entry.document)],
        metadatas: [limited.map((item) => item.entry.metadata)],
        distances: [limited.map((item) => item.distance)],
      };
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

  describe('listDocuments', () => {
    it('returns an empty array for an empty collection', async () => {
      const { client } = createFakeChroma();
      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
      );

      expect(await repo.listDocuments()).toEqual([]);
    });

    it('aggregates multiple chunks per document without duplicates and without requesting documents content', async () => {
      const getMock = vi.fn().mockResolvedValue({
        ids: ['d1:0', 'd2:0', 'd1:1', 'd1:2'],
        documents: [],
        metadatas: [
          { documentId: 'doc-1', filename: 'server.ts', chunkIndex: 0, startLine: 1, endLine: 10 },
          { documentId: 'doc-2', filename: 'README.md', chunkIndex: 0, startLine: 1, endLine: 5 },
          { documentId: 'doc-1', filename: 'server.ts', chunkIndex: 1, startLine: 9, endLine: 20 },
          { documentId: 'doc-1', filename: 'server.ts', chunkIndex: 2, startLine: 19, endLine: 30 },
        ],
      });

      const fakeClient = {
        heartbeat: vi.fn(async () => Date.now()),
        getOrCreateCollection: vi.fn(async () => ({
          add: vi.fn(),
          get: getMock,
          query: vi.fn(),
          delete: vi.fn(),
          count: vi.fn(async () => 4),
        })),
      };

      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, fakeClient),
      );

      const docs = await repo.listDocuments();

      expect(getMock).toHaveBeenCalledWith({ include: ['metadatas'] });
      expect(docs).toEqual([
        { documentId: 'doc-2', filename: 'README.md', chunkCount: 1 },
        { documentId: 'doc-1', filename: 'server.ts', chunkCount: 3 },
      ]);
    });

    it('skips missing or malformed metadata records and falls back filename safely', async () => {
      const fakeClient = {
        heartbeat: vi.fn(async () => Date.now()),
        getOrCreateCollection: vi.fn(async () => ({
          add: vi.fn(),
          get: vi.fn().mockResolvedValue({
            ids: ['bad1', 'bad2', 'ok1', 'ok2'],
            documents: [],
            metadatas: [
              null,
              { documentId: '', filename: 'empty-id.ts' },
              { documentId: 'doc-x', filename: '' },
              { documentId: 'doc-x', filename: 'recovered.ts' },
            ],
          }),
          query: vi.fn(),
          delete: vi.fn(),
          count: vi.fn(async () => 4),
        })),
      };

      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, fakeClient),
      );

      expect(await repo.listDocuments()).toEqual([
        { documentId: 'doc-x', filename: 'recovered.ts', chunkCount: 2 },
      ]);
    });

    it('wraps ChromaDB read failures in VECTOR_STORE_ERROR', async () => {
      const fakeClient = {
        heartbeat: vi.fn(async () => Date.now()),
        getOrCreateCollection: vi.fn(async () => ({
          add: vi.fn(),
          get: vi.fn().mockRejectedValue(new Error('disk error')),
          query: vi.fn(),
          delete: vi.fn(),
          count: vi.fn(async () => 0),
        })),
      };

      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, fakeClient),
      );

      await expect(repo.listDocuments()).rejects.toMatchObject({
        statusCode: 502,
        code: 'VECTOR_STORE_ERROR',
      });
    });
  });

  describe('searchSimilar', () => {
    it('forwards query embedding, maps all metadata, converts cosine distance to similarity, and orders descending', async () => {
      const { client, collection } = createFakeChroma();
      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
      );

      await repo.addChunks([
        {
          chunk: {
            chunkId: 'doc-1:chunk:0',
            documentId: 'doc-1',
            filename: 'low.ts',
            chunkIndex: 0,
            content: 'orthogonal content',
            startLine: 1,
            endLine: 5,
          },
          embedding: [0, 1],
        },
        {
          chunk: {
            chunkId: 'doc-2:chunk:2',
            documentId: 'doc-2',
            filename: 'high.md',
            chunkIndex: 2,
            content: 'exact match content',
            startLine: 15,
            endLine: 25,
          },
          embedding: [1, 0],
        },
        {
          chunk: {
            chunkId: 'doc-3:chunk:1',
            documentId: 'doc-3',
            filename: 'opp.txt',
            chunkIndex: 1,
            content: 'opposite content',
            startLine: 3,
            endLine: 4,
          },
          embedding: [-1, 0],
        },
      ]);

      const results = await repo.searchSimilar([1, 0], 3);

      expect(collection.query).toHaveBeenCalledWith({
        queryEmbeddings: [[1, 0]],
        nResults: 3,
        include: ['documents', 'metadatas', 'distances'],
      });

      expect(results).toHaveLength(3);
      expect(results[0]).toMatchObject({
        chunkId: 'doc-2:chunk:2',
        documentId: 'doc-2',
        filename: 'high.md',
        chunkIndex: 2,
        startLine: 15,
        endLine: 25,
        content: 'exact match content',
      });
      expect(results[0]!.distance).toBeCloseTo(0);
      expect(results[0]!.similarity).toBeCloseTo(1);

      expect(results[1]!.chunkId).toBe('doc-1:chunk:0');
      expect(results[1]!.distance).toBeCloseTo(1);
      expect(results[1]!.similarity).toBeCloseTo(0);

      // Opposite vector preserves the negative cosine similarity range [-1, 1].
      expect(results[2]!.chunkId).toBe('doc-3:chunk:1');
      expect(results[2]!.distance).toBeCloseTo(2);
      expect(results[2]!.similarity).toBeCloseTo(-1);
    });

    it('returns an empty array without querying when the collection is empty', async () => {
      const { client, collection } = createFakeChroma();
      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
      );

      const results = await repo.searchSimilar([1, 0, 0], 5);

      expect(results).toEqual([]);
      expect(collection.query).not.toHaveBeenCalled();
    });

    it('clamps nResults to the collection size when fewer chunks exist than topK', async () => {
      const { client, collection } = createFakeChroma();
      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
      );

      await repo.addChunks([
        {
          chunk: {
            chunkId: 'doc-1:chunk:0',
            documentId: 'doc-1',
            filename: 'only.ts',
            chunkIndex: 0,
            content: 'only chunk',
            startLine: 1,
            endLine: 2,
          },
          embedding: [1, 0],
        },
      ]);

      const results = await repo.searchSimilar([1, 0], 10);

      expect(collection.query).toHaveBeenCalledWith({
        queryEmbeddings: [[1, 0]],
        nResults: 1,
        include: ['documents', 'metadatas', 'distances'],
      });
      expect(results).toHaveLength(1);
    });

    it('rejects empty or non-finite query embeddings', async () => {
      const { client, collection } = createFakeChroma();
      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
      );

      await expect(repo.searchSimilar([], 3)).rejects.toThrow(/non-empty array/i);
      await expect(repo.searchSimilar([1, Number.NaN], 3)).rejects.toThrow(/finite numeric/i);
      await expect(repo.searchSimilar([Number.POSITIVE_INFINITY, 0], 3)).rejects.toThrow(
        /finite numeric/i,
      );
      expect(collection.query).not.toHaveBeenCalled();
    });

    it('rejects invalid topK values', async () => {
      const { client, collection } = createFakeChroma();
      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
      );

      await expect(repo.searchSimilar([1, 0], 0)).rejects.toThrow(/positive integer/i);
      await expect(repo.searchSimilar([1, 0], -2)).rejects.toThrow(/positive integer/i);
      await expect(repo.searchSimilar([1, 0], 1.5)).rejects.toThrow(/positive integer/i);
      expect(collection.query).not.toHaveBeenCalled();
    });

    it('wraps ChromaDB query failures in an AppError', async () => {
      const { client, collection } = createFakeChroma();
      const repo = new ChromaDocumentRepository(
        new ChromaConnectionManager({ host: 'localhost', port: 8000 }, client),
      );

      await repo.addChunks([
        {
          chunk: {
            chunkId: 'doc-1:chunk:0',
            documentId: 'doc-1',
            filename: 'a.ts',
            chunkIndex: 0,
            content: 'hello',
            startLine: 1,
            endLine: 1,
          },
          embedding: [1, 0],
        },
      ]);

      vi.mocked(collection.query).mockRejectedValueOnce(new Error('query timeout'));

      await expect(repo.searchSimilar([1, 0], 1)).rejects.toThrow(
        /Failed to search similar chunks in ChromaDB: query timeout/,
      );
    });
  });
});
