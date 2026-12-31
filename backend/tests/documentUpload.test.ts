import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { UPLOAD_LIMITS } from '../src/ingestion/types.js';

const app = createApp({
  FRONTEND_URL: 'http://localhost:5173',
  NODE_ENV: 'test',
});

describe('POST /api/documents/upload', () => {
  it('ingests a single TypeScript file and returns metadata with chunks', async () => {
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

    const doc = response.body.documents[0];
    expect(doc.documentId).toBeTruthy();
    expect(doc.filename).toBe('greet.ts');
    expect(doc.extension).toBe('.ts');
    expect(doc.totalCharacters).toBe(tsContent.length);
    expect(doc.chunkCount).toBe(1);
    expect(doc.chunks[0]).toMatchObject({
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
  });

  it('rejects requests with no files', async () => {
    const response = await request(app).post('/api/documents/upload');

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('NO_FILES_UPLOADED');
  });

  it('rejects unsupported file extensions', async () => {
    const response = await request(app)
      .post('/api/documents/upload')
      .attach('files', Buffer.from('print("hello")', 'utf-8'), {
        filename: 'main.py',
        contentType: 'text/plain',
      });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('rejects empty files', async () => {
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
