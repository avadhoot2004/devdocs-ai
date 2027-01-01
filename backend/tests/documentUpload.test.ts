import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { EmbeddingService } from '../src/embeddings/types.js';
import { UPLOAD_LIMITS } from '../src/ingestion/types.js';
import { AppError } from '../src/utils/errors.js';
import type { ChunkVectorInput, StoredChunkRecord, VectorRepository } from '../src/vectorstore/types.js';

function createTestDeps() {
  const records = new Map<string, StoredChunkRecord>();

  const embeddingService: EmbeddingService = {
    embedDocuments: vi.fn(async (texts: string[]) =>
      texts.map((_, idx) => [idx + 0.1, idx + 0.2, idx + 0.3]),
    ),
    embedQuery: vi.fn(async () => [0.1, 0.2, 0.3]),
  };

  const vectorRepository: VectorRepository = {
    initialize: vi.fn(async () => {}),
    healthCheck: vi.fn(async () => true),
    addChunks: vi.fn(async (items: ChunkVectorInput[]) => {
      for (const { chunk } of items) {
        records.set(chunk.chunkId, {
          chunkId: chunk.chunkId,
          documentId: chunk.documentId,
          filename: chunk.filename,
          chunkIndex: chunk.chunkIndex,
          startLine: chunk.startLine,
          endLine: chunk.endLine,
          content: chunk.content,
        });
      }
    }),
    getChunksByDocumentId: vi.fn(async (documentId: string) =>
      Array.from(records.values())
        .filter((r) => r.documentId === documentId)
        .sort((a, b) => a.chunkIndex - b.chunkIndex),
    ),
    listDocuments: vi.fn(async () => {
      const map = new Map<string, { documentId: string; filename: string; chunkCount: number }>();
      for (const r of records.values()) {
        const existing = map.get(r.documentId);
        if (existing) {
          existing.chunkCount += 1;
        } else {
          map.set(r.documentId, {
            documentId: r.documentId,
            filename: r.filename,
            chunkCount: 1,
          });
        }
      }
      return Array.from(map.values());
    }),
    searchSimilar: vi.fn(async () => []),
    deleteByDocumentId: vi.fn(async (documentId: string) => {
      for (const [id, r] of Array.from(records.entries())) {
        if (r.documentId === documentId) {
          records.delete(id);
        }
      }
    }),
    countChunks: vi.fn(async () => records.size),
  };

  const app = createApp(
    { FRONTEND_URL: 'http://localhost:5173', NODE_ENV: 'test' },
    { embeddingService, vectorRepository },
  );

  return { app, embeddingService, vectorRepository, records };
}

describe('POST /api/documents/upload (Phase 3 pipeline)', () => {
  it('ingests, embeds, stores a TypeScript file, and allows retrieving stored chunks', async () => {
    const { app, embeddingService, vectorRepository } = createTestDeps();
    const tsContent = 'export function greet(name: string): string {\n  return `Hello, ${name}`;\n}\n';

    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', Buffer.from(tsContent, 'utf-8'), {
        filename: 'greet.ts',
        contentType: 'application/octet-stream',
      });

    expect(response.status).toBe(201);
    expect(response.body.status).toBe('ok');
    expect(response.body.count).toBe(1);

    const listResp = await request(app).get('/api/documents');
    expect(listResp.status).toBe(200);
    expect(listResp.body).toEqual({
      status: 'ok',
      count: 1,
      documents: [
        {
          documentId: response.body.documents[0].documentId,
          filename: 'greet.ts',
          chunkCount: 1,
        },
      ],
    });

    const doc = response.body.documents[0];
    expect(doc.documentId).toBeTruthy();
    expect(doc.filename).toBe('greet.ts');
    expect(doc.extension).toBe('.ts');
    expect(doc.totalCharacters).toBe(tsContent.length);
    expect(doc.chunkCount).toBe(1);
    expect(doc.storageStatus).toBe('stored');

    expect(embeddingService.embedDocuments).toHaveBeenCalledWith([tsContent]);
    expect(vectorRepository.addChunks).toHaveBeenCalledTimes(1);

    const getResp = await request(app).get(`/api/documents/${doc.documentId}/chunks`);
    expect(getResp.status).toBe(200);
    expect(getResp.body.chunkCount).toBe(1);
    expect(getResp.body.chunks[0]).toMatchObject({
      chunkId: `${doc.documentId}:chunk:0`,
      documentId: doc.documentId,
      filename: 'greet.ts',
      chunkIndex: 0,
      content: tsContent,
      startLine: 1,
      endLine: 4,
    });
  });

  it('ingests multiple supported files in a single request', async () => {
    const { app, vectorRepository } = createTestDeps();

    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', Buffer.from('# Heading\n\nSome docs.\n', 'utf-8'), {
        filename: 'README.md',
        contentType: 'text/markdown',
      })
      .attach('files', Buffer.from('Plain text note line 1\nline 2', 'utf-8'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      })
      .attach('files', Buffer.from('module.exports = { ready: true };', 'utf-8'), {
        filename: 'config.js',
        contentType: 'application/javascript',
      });

    expect(response.status).toBe(201);
    expect(response.body.count).toBe(3);
    expect(response.body.documents.map((d: { filename: string }) => d.filename)).toEqual([
      'README.md',
      'notes.txt',
      'config.js',
    ]);
    expect(await vectorRepository.countChunks()).toBe(3);
  });

  it('rolls back already-stored documents if a subsequent write fails during multi-file upload', async () => {
    const { app, vectorRepository, records } = createTestDeps();
    const originalAdd = vectorRepository.addChunks;
    let callCount = 0;

    vectorRepository.addChunks = vi.fn(async (items: ChunkVectorInput[]) => {
      callCount += 1;
      if (callCount === 2) {
        throw new AppError('Simulated ChromaDB failure', 502, 'VECTOR_STORE_ERROR');
      }
      await originalAdd(items);
    });

    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', Buffer.from('first file content', 'utf-8'), {
        filename: 'first.txt',
        contentType: 'text/plain',
      })
      .attach('files', Buffer.from('second file content', 'utf-8'), {
        filename: 'second.txt',
        contentType: 'text/plain',
      });

    expect(response.status).toBe(502);
    expect(response.body.code).toBe('VECTOR_STORE_ERROR');
    expect(vectorRepository.deleteByDocumentId).toHaveBeenCalledTimes(1);
    expect(records.size).toBe(0);
  });

  it('rejects requests with no files', async () => {
    const { app, embeddingService } = createTestDeps();
    const response = await request(app).post('/api/documents/upload');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('NO_FILES_UPLOADED');
    expect(embeddingService.embedDocuments).not.toHaveBeenCalled();
  });

  it('rejects unsupported file extensions before calling Gemini', async () => {
    const { app, embeddingService } = createTestDeps();
    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', Buffer.from('print("hello")', 'utf-8'), {
        filename: 'main.py',
        contentType: 'text/plain',
      });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('UNSUPPORTED_FILE_TYPE');
    expect(embeddingService.embedDocuments).not.toHaveBeenCalled();
  });

  it('rejects empty files', async () => {
    const { app } = createTestDeps();
    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', Buffer.alloc(0), {
        filename: 'empty.txt',
        contentType: 'text/plain',
      });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('EMPTY_FILE');
  });

  it('rejects files larger than 2 MB with 413', async () => {
    const { app } = createTestDeps();
    const oversized = Buffer.alloc(UPLOAD_LIMITS.maxFileSizeBytes + 10, 'x');

    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', oversized, {
        filename: 'large.txt',
        contentType: 'text/plain',
      });

    expect(response.status).toBe(413);
    expect(response.body.code).toBe('FILE_TOO_LARGE');
  });

  it('rejects binary content disguised as a .txt file', async () => {
    const { app } = createTestDeps();
    const binaryBuffer = Buffer.from([0x00, 0xff, 0xfe, 0x01, 0x02]);

    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', binaryBuffer, {
        filename: 'fake.txt',
        contentType: 'text/plain',
      });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('INVALID_FILE_CONTENT');
  });
});
