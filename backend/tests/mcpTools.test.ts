import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createMcpServer,
  type McpServerDependencies,
} from '../src/mcp/createMcpServer.js';
import { toToolErrorResult } from '../src/mcp/errors.js';
import { INSUFFICIENT_CONTEXT_ANSWER } from '../src/services/rag.service.js';
import { AppError } from '../src/utils/errors.js';

interface TestHarness {
  client: Client;
  deps: {
    retrievalService: { retrieve: ReturnType<typeof vi.fn> };
    ragService: { answerQuestion: ReturnType<typeof vi.fn> };
    vectorRepository: {
      initialize: ReturnType<typeof vi.fn>;
      healthCheck: ReturnType<typeof vi.fn>;
      addChunks: ReturnType<typeof vi.fn>;
      getChunksByDocumentId: ReturnType<typeof vi.fn>;
      listDocuments: ReturnType<typeof vi.fn>;
      searchSimilar: ReturnType<typeof vi.fn>;
      deleteByDocumentId: ReturnType<typeof vi.fn>;
      countChunks: ReturnType<typeof vi.fn>;
    };
  };
  close: () => Promise<void>;
}

const activeClosers: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (activeClosers.length > 0) {
    const close = activeClosers.pop();
    if (close) {
      await close();
    }
  }
});

async function setupHarness(): Promise<TestHarness> {
  const deps: TestHarness['deps'] = {
    retrievalService: {
      retrieve: vi.fn(),
    },
    ragService: {
      answerQuestion: vi.fn(),
    },
    vectorRepository: {
      initialize: vi.fn(),
      healthCheck: vi.fn(),
      addChunks: vi.fn(),
      getChunksByDocumentId: vi.fn(),
      listDocuments: vi.fn(),
      searchSimilar: vi.fn(),
      deleteByDocumentId: vi.fn(),
      countChunks: vi.fn(),
    },
  };

  const server = createMcpServer(deps as unknown as McpServerDependencies);
  const client = new Client({ name: 'mcp-tools-test-client', version: '0.1.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

  const close = async () => {
    await Promise.allSettled([client.close(), server.close()]);
  };
  activeClosers.push(close);

  return { client, deps, close };
}

function getFirstText(result: { content?: unknown }): string {
  const content = Array.isArray(result.content) ? result.content : [];
  const first = content[0] as { type?: string; text?: string } | undefined;
  return typeof first?.text === 'string' ? first.text : '';
}

describe('MCP tool discovery and Zod v4 schemas', () => {
  it('exposes JSON schemas for all three tools', async () => {
    const { client } = await setupHarness();
    const { tools } = await client.listTools();

    expect(tools).toHaveLength(4);

    const byName = new Map(tools.map((tool) => [tool.name, tool]));
    expect(byName.get('list_documents')?.inputSchema).toMatchObject({
      type: 'object',
    });
    expect(byName.get('search_documents')?.inputSchema).toMatchObject({
      type: 'object',
      required: ['query'],
    });
    expect(byName.get('ask_documents')?.inputSchema).toMatchObject({
      type: 'object',
      required: ['question'],
    });
    expect(byName.get('get_document_chunks')?.inputSchema).toMatchObject({
      type: 'object',
      required: ['documentId'],
    });
  });
});

describe('search_documents tool', () => {
  it('returns structured semantic search matches and forwards options', async () => {
    const { client, deps } = await setupHarness();
    deps.retrievalService.retrieve.mockResolvedValue({
      query: 'chunking logic',
      totalFound: 1,
      results: [
        {
          chunkId: 'doc-1:0',
          documentId: 'doc-1',
          filename: 'chunker.ts',
          chunkIndex: 0,
          startLine: 1,
          endLine: 40,
          content: 'export function chunkText() {}',
          distance: 0.15,
          similarity: 0.85,
        },
      ],
    });

    const result = await client.callTool({
      name: 'search_documents',
      arguments: {
        query: '  chunking logic  ',
        topK: 3,
        minSimilarity: 0.5,
        taskType: 'CODE_RETRIEVAL_QUERY',
      },
    });

    expect(result.isError).toBeFalsy();
    expect(deps.retrievalService.retrieve).toHaveBeenCalledWith('chunking logic', {
      topK: 3,
      minSimilarity: 0.5,
      taskType: 'CODE_RETRIEVAL_QUERY',
    });
    expect(result.structuredContent).toEqual({
      query: 'chunking logic',
      totalFound: 1,
      results: [
        {
          chunkId: 'doc-1:0',
          documentId: 'doc-1',
          filename: 'chunker.ts',
          chunkIndex: 0,
          startLine: 1,
          endLine: 40,
          content: 'export function chunkText() {}',
          distance: 0.15,
          similarity: 0.85,
        },
      ],
    });
  });

  it('returns a successful empty structured result when no chunks match', async () => {
    const { client, deps } = await setupHarness();
    deps.retrievalService.retrieve.mockResolvedValue({
      query: 'nonexistent symbol',
      totalFound: 0,
      results: [],
    });

    const result = await client.callTool({
      name: 'search_documents',
      arguments: { query: 'nonexistent symbol' },
    });

    expect(result.isError).toBeFalsy();
    expect(deps.retrievalService.retrieve).toHaveBeenCalledWith('nonexistent symbol', undefined);
    expect(result.structuredContent).toEqual({
      query: 'nonexistent symbol',
      totalFound: 0,
      results: [],
    });
  });

  it('rejects invalid inputs via Zod v4 validation without calling the service', async () => {
    const { client, deps } = await setupHarness();

    const emptyQuery = await client.callTool({
      name: 'search_documents',
      arguments: { query: '   ' },
    });
    expect(emptyQuery.isError).toBe(true);

    const badTopK = await client.callTool({
      name: 'search_documents',
      arguments: { query: 'auth', topK: 99 },
    });
    expect(badTopK.isError).toBe(true);

    const badSimilarity = await client.callTool({
      name: 'search_documents',
      arguments: { query: 'auth', minSimilarity: 1.5 },
    });
    expect(badSimilarity.isError).toBe(true);

    expect(deps.retrievalService.retrieve).not.toHaveBeenCalled();
  });

  it('maps ChromaDB failures to structured isError results', async () => {
    const { client, deps } = await setupHarness();
    deps.retrievalService.retrieve.mockRejectedValue(
      new AppError('Failed to initialize ChromaDB collection', 503, 'VECTOR_STORE_UNAVAILABLE'),
    );

    const result = await client.callTool({
      name: 'search_documents',
      arguments: { query: 'vector store' },
    });

    expect(result.isError).toBe(true);
    expect(getFirstText(result)).toContain('[VECTOR_STORE_UNAVAILABLE]');
  });
});

describe('ask_documents tool', () => {
  it('returns grounded answer and source citations from RagService', async () => {
    const { client, deps } = await setupHarness();
    deps.ragService.answerQuestion.mockResolvedValue({
      question: 'How does timeout handling work?',
      answer: 'GeminiLlmClient uses AbortController with GEMINI_TIMEOUT_MS [1].',
      hasSufficientContext: true,
      sources: [
        {
          sourceId: 1,
          filename: 'geminiClient.ts',
          chunkIndex: 0,
          startLine: 1,
          endLine: 80,
        },
      ],
    });

    const result = await client.callTool({
      name: 'ask_documents',
      arguments: {
        question: 'How does timeout handling work?',
        topK: 4,
      },
    });

    expect(result.isError).toBeFalsy();
    expect(deps.ragService.answerQuestion).toHaveBeenCalledWith(
      'How does timeout handling work?',
      { topK: 4 },
    );
    expect(result.structuredContent).toEqual({
      question: 'How does timeout handling work?',
      answer: 'GeminiLlmClient uses AbortController with GEMINI_TIMEOUT_MS [1].',
      hasSufficientContext: true,
      sources: [
        {
          sourceId: 1,
          filename: 'geminiClient.ts',
          chunkIndex: 0,
          startLine: 1,
          endLine: 80,
        },
      ],
    });
  });

  it('preserves insufficient-context responses as normal tool successes', async () => {
    const { client, deps } = await setupHarness();
    deps.ragService.answerQuestion.mockResolvedValue({
      question: 'Unrelated topic',
      answer: INSUFFICIENT_CONTEXT_ANSWER,
      hasSufficientContext: false,
      sources: [],
    });

    const result = await client.callTool({
      name: 'ask_documents',
      arguments: { question: 'Unrelated topic' },
    });

    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({
      question: 'Unrelated topic',
      answer: INSUFFICIENT_CONTEXT_ANSWER,
      hasSufficientContext: false,
      sources: [],
    });
  });

  it('rejects empty questions without invoking RagService', async () => {
    const { client, deps } = await setupHarness();

    const result = await client.callTool({
      name: 'ask_documents',
      arguments: { question: '' },
    });

    expect(result.isError).toBe(true);
    expect(deps.ragService.answerQuestion).not.toHaveBeenCalled();
  });

  it('surfaces Gemini timeouts and upstream 503 errors cleanly', async () => {
    const { client, deps } = await setupHarness();
    deps.ragService.answerQuestion.mockRejectedValueOnce(
      new AppError('Gemini generation timed out. Please try again.', 504, 'LLM_TIMEOUT'),
    );

    const timeoutResult = await client.callTool({
      name: 'ask_documents',
      arguments: { question: 'Slow question' },
    });
    expect(timeoutResult.isError).toBe(true);
    expect(getFirstText(timeoutResult)).toContain('[LLM_TIMEOUT]');

    deps.ragService.answerQuestion.mockRejectedValueOnce(
      new AppError('Upstream 503 UNAVAILABLE key=secret123', 502, 'LLM_ERROR'),
    );
    const unavailableResult = await client.callTool({
      name: 'ask_documents',
      arguments: { question: 'Retry later' },
    });
    expect(unavailableResult.isError).toBe(true);
    expect(getFirstText(unavailableResult)).toContain('[LLM_ERROR]');
    expect(getFirstText(unavailableResult)).not.toContain('secret123');
    expect(getFirstText(unavailableResult)).toContain('key=[REDACTED]');
  });
});

describe('get_document_chunks tool', () => {
  it('returns stored chunks for a valid document ID', async () => {
    const { client, deps } = await setupHarness();
    deps.vectorRepository.getChunksByDocumentId.mockResolvedValue([
      {
        chunkId: 'doc-42:0',
        documentId: 'doc-42',
        filename: 'README.md',
        chunkIndex: 0,
        startLine: 1,
        endLine: 25,
        content: '# DevDocs AI',
      },
      {
        chunkId: 'doc-42:1',
        documentId: 'doc-42',
        filename: 'README.md',
        chunkIndex: 1,
        startLine: 21,
        endLine: 50,
        content: '## Setup',
      },
    ]);

    const result = await client.callTool({
      name: 'get_document_chunks',
      arguments: { documentId: '  doc-42  ' },
    });

    expect(result.isError).toBeFalsy();
    expect(deps.vectorRepository.getChunksByDocumentId).toHaveBeenCalledWith('doc-42');
    expect(result.structuredContent).toEqual({
      documentId: 'doc-42',
      chunkCount: 2,
      chunks: [
        {
          chunkId: 'doc-42:0',
          documentId: 'doc-42',
          filename: 'README.md',
          chunkIndex: 0,
          startLine: 1,
          endLine: 25,
          content: '# DevDocs AI',
        },
        {
          chunkId: 'doc-42:1',
          documentId: 'doc-42',
          filename: 'README.md',
          chunkIndex: 1,
          startLine: 21,
          endLine: 50,
          content: '## Setup',
        },
      ],
    });
  });

  it('returns DOCUMENT_NOT_FOUND tool error when repository returns no chunks', async () => {
    const { client, deps } = await setupHarness();
    deps.vectorRepository.getChunksByDocumentId.mockResolvedValue([]);

    const result = await client.callTool({
      name: 'get_document_chunks',
      arguments: { documentId: 'missing-doc' },
    });

    expect(result.isError).toBe(true);
    expect(getFirstText(result)).toContain('[DOCUMENT_NOT_FOUND]');
    expect(getFirstText(result)).toContain('missing-doc');
  });

  it('rejects empty documentId without calling the repository', async () => {
    const { client, deps } = await setupHarness();

    const result = await client.callTool({
      name: 'get_document_chunks',
      arguments: { documentId: '   ' },
    });

    expect(result.isError).toBe(true);
    expect(deps.vectorRepository.getChunksByDocumentId).not.toHaveBeenCalled();
  });

  it('maps repository errors and unexpected errors safely without leaking internals', async () => {
    const { client, deps } = await setupHarness();
    deps.vectorRepository.getChunksByDocumentId.mockRejectedValueOnce(
      new AppError('Failed to retrieve chunks', 502, 'VECTOR_STORE_ERROR'),
    );

    const repoError = await client.callTool({
      name: 'get_document_chunks',
      arguments: { documentId: 'doc-1' },
    });
    expect(repoError.isError).toBe(true);
    expect(getFirstText(repoError)).toContain('[VECTOR_STORE_ERROR]');

    deps.vectorRepository.getChunksByDocumentId.mockRejectedValueOnce(
      new Error('secret stack detail AIzaSyFakeKey123456'),
    );
    const unexpectedError = await client.callTool({
      name: 'get_document_chunks',
      arguments: { documentId: 'doc-1' },
    });
    expect(unexpectedError.isError).toBe(true);
    expect(getFirstText(unexpectedError)).toBe(
      '[INTERNAL_ERROR] An unexpected internal error occurred while executing the tool.',
    );
    expect(getFirstText(unexpectedError)).not.toContain('AIzaSyFakeKey123456');
  });
});

describe('list_documents tool', () => {
  it('returns stored document summaries and handles empty collections', async () => {
    const { client, deps } = await setupHarness();
    deps.vectorRepository.listDocuments.mockResolvedValueOnce([
      { documentId: 'doc-1', filename: 'errors.ts', chunkCount: 2 },
    ]);

    const result = await client.callTool({ name: 'list_documents', arguments: {} });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({
      count: 1,
      documents: [{ documentId: 'doc-1', filename: 'errors.ts', chunkCount: 2 }],
    });

    deps.vectorRepository.listDocuments.mockResolvedValueOnce([]);
    const emptyResult = await client.callTool({ name: 'list_documents', arguments: {} });
    expect(emptyResult.isError).toBeFalsy();
    expect(emptyResult.structuredContent).toEqual({
      count: 0,
      documents: [],
    });
  });

  it('maps ChromaDB errors cleanly', async () => {
    const { client, deps } = await setupHarness();
    deps.vectorRepository.listDocuments.mockRejectedValueOnce(
      new AppError('Failed to list stored documents from ChromaDB', 502, 'VECTOR_STORE_ERROR'),
    );

    const result = await client.callTool({ name: 'list_documents', arguments: {} });
    expect(result.isError).toBe(true);
    expect(getFirstText(result)).toContain('[VECTOR_STORE_ERROR]');
  });
});

describe('toToolErrorResult', () => {
  it('redacts API keys in AppError messages', () => {
    const result = toToolErrorResult(
      new AppError('Upstream failed for AIzaSyExampleToken123', 502, 'LLM_ERROR'),
    );
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: '[LLM_ERROR] Upstream failed for [REDACTED]' }],
    });
  });
});
