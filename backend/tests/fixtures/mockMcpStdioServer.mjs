/**
 * Test-only stdio MCP server fixture.
 * Reuses the compiled production createMcpServer() and official serveStdio()
 * transport with deterministic mocked dependencies (no live Gemini/ChromaDB).
 */
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createMcpServer, MCP_SERVER_NAME, MCP_SERVER_VERSION } from '../../dist/mcp/createMcpServer.js';
import { INSUFFICIENT_CONTEXT_ANSWER } from '../../dist/services/rag.service.js';
import { AppError } from '../../dist/utils/errors.js';

const mode = process.argv[2] ?? 'default';

const SAMPLE_CHUNK = {
  chunkId: 'doc-1:0',
  documentId: 'doc-1',
  filename: 'geminiClient.ts',
  chunkIndex: 0,
  startLine: 1,
  endLine: 45,
  content: 'export const DEFAULT_GEMINI_TIMEOUT_MS = 60_000;',
};

const services = {
  retrievalService: {
    async retrieve(query, options) {
      if (mode === 'errors' || query === 'trigger-vector-error') {
        throw new AppError(
          'ChromaDB collection is temporarily unavailable',
          503,
          'VECTOR_STORE_UNAVAILABLE',
        );
      }
      if (query === 'no-matches') {
        return { query, totalFound: 0, results: [] };
      }
      return {
        query,
        totalFound: 1,
        results: [
          {
            ...SAMPLE_CHUNK,
            distance: 0.12,
            similarity: 0.88,
            ...(options?.topK ? {} : {}),
          },
        ],
      };
    },
  },
  ragService: {
    async answerQuestion(question) {
      if (mode === 'errors' || question === 'trigger-timeout') {
        throw new AppError(
          'Gemini generation timed out. Please try again.',
          504,
          'LLM_TIMEOUT',
        );
      }
      if (question === 'trigger-secret-leak') {
        throw new AppError(
          'Upstream 503 UNAVAILABLE key=test-secret-value',
          502,
          'LLM_ERROR',
        );
      }
      if (question === 'no-context') {
        return {
          question,
          answer: INSUFFICIENT_CONTEXT_ANSWER,
          hasSufficientContext: false,
          sources: [],
        };
      }
      return {
        question,
        answer: 'Default timeout is 60 seconds using AbortController [1].',
        hasSufficientContext: true,
        sources: [
          {
            sourceId: 1,
            filename: 'geminiClient.ts',
            chunkIndex: 0,
            startLine: 1,
            endLine: 45,
          },
        ],
      };
    },
  },
  vectorRepository: {
    async initialize() {},
    async healthCheck() {
      return true;
    },
    async addChunks() {},
    async getChunksByDocumentId(documentId) {
      if (mode === 'errors' || documentId === 'trigger-repo-error') {
        throw new AppError('Failed to read from ChromaDB', 502, 'VECTOR_STORE_ERROR');
      }
      if (documentId !== 'doc-1') {
        return [];
      }
      return [SAMPLE_CHUNK];
    },
    async listDocuments() {
      if (mode === 'errors') {
        throw new AppError('Failed to list stored documents from ChromaDB', 502, 'VECTOR_STORE_ERROR');
      }
      return [
        {
          documentId: SAMPLE_CHUNK.documentId,
          filename: SAMPLE_CHUNK.filename,
          chunkCount: 1,
        },
      ];
    },
    async searchSimilar() {
      return [];
    },
    async deleteByDocumentId() {},
    async countChunks() {
      return 1;
    },
  },
};

const handle = serveStdio(() => createMcpServer(services), {
  onerror: (error) => {
    console.error(`[${MCP_SERVER_NAME}] Fixture transport error: ${error.message}`);
  },
});

let closing = false;
const shutdown = async (signal) => {
  if (closing) {
    return;
  }
  closing = true;
  console.error(`[${MCP_SERVER_NAME}] Fixture received ${signal}, shutting down`);
  await handle.close();
  process.exitCode = 0;
};

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

console.error(`[${MCP_SERVER_NAME}] Fixture MCP stdio server v${MCP_SERVER_VERSION} ready`);
