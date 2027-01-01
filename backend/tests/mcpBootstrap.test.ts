import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { describe, expect, it, vi } from 'vitest';
import {
  createMcpServer,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  type McpServerDependencies,
} from '../src/mcp/createMcpServer.js';
import { createCoreServices } from '../src/services/createServices.js';

function createMockMcpDeps(): McpServerDependencies {
  return {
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
}

describe('createCoreServices', () => {
  it('constructs default core services without throwing when API keys are omitted', () => {
    const services = createCoreServices({
      GEMINI_MODEL: 'gemini-3.8-flash',
      GEMINI_TIMEOUT_MS: 60000,
      GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
      EMBEDDING_DIMENSIONS: 768,
      CHROMA_HOST: 'localhost',
      CHROMA_PORT: 8000,
    });

    expect(services.embeddingService).toBeDefined();
    expect(services.vectorRepository).toBeDefined();
    expect(services.retrievalService).toBeDefined();
    expect(services.llmService).toBeDefined();
    expect(services.ragService).toBeDefined();
  });

  it('uses injected dependencies when provided', () => {
    const mockDeps = createMockMcpDeps();
    const services = createCoreServices({}, mockDeps);

    expect(services.retrievalService).toBe(mockDeps.retrievalService);
    expect(services.ragService).toBe(mockDeps.ragService);
    expect(services.vectorRepository).toBe(mockDeps.vectorRepository);
  });
});

describe('createMcpServer', () => {
  it('connects over InMemoryTransport and exposes all three DevDocs tools', async () => {
    const server = createMcpServer(createMockMcpDeps());
    const client = new Client({ name: 'test-client', version: '0.0.1' });

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    try {
      await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

      expect(client.getServerVersion()).toMatchObject({
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
      });

      const toolsResult = await client.listTools();
      expect(toolsResult.tools.map((tool) => tool.name).sort()).toEqual([
        'ask_documents',
        'get_document_chunks',
        'list_documents',
        'search_documents',
      ]);
    } finally {
      await Promise.allSettled([client.close(), server.close()]);
    }
  });

  it('starts dist/mcp/server.js over stdio from an external cwd with diagnostics on stderr only', async () => {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const entryPoint = resolve(currentDir, '../dist/mcp/server.js');

    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [entryPoint],
      cwd: tmpdir(),
      stderr: 'pipe',
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string',
          ),
        ),
        NODE_ENV: 'test',
      },
    });

    const stderrChunks: string[] = [];
    transport.stderr?.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk.toString('utf8'));
    });

    const client = new Client({ name: 'stdio-smoke-client', version: '0.0.1' });

    try {
      await client.connect(transport);

      expect(client.getServerVersion()).toMatchObject({
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
      });

      const toolsResult = await client.listTools();
      expect(toolsResult.tools.map((tool) => tool.name).sort()).toEqual([
        'ask_documents',
        'get_document_chunks',
        'list_documents',
        'search_documents',
      ]);
    } finally {
      await client.close();
    }

    const stderrOutput = stderrChunks.join('');
    expect(stderrOutput).toContain(`[${MCP_SERVER_NAME}] MCP stdio server v${MCP_SERVER_VERSION} ready`);
  });
});
