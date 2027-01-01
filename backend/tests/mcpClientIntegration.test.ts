import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from '../src/mcp/createMcpServer.js';
import { INSUFFICIENT_CONTEXT_ANSWER } from '../src/services/rag.service.js';
import {
  connectMcpClient,
  MOCK_MCP_SERVER_FIXTURE,
  PROD_MCP_SERVER_ENTRY,
  type ConnectedMcpClient,
} from './helpers/mcpClientHarness.js';

const openClients: ConnectedMcpClient[] = [];

afterEach(async () => {
  while (openClients.length > 0) {
    const client = openClients.pop();
    if (client) {
      await client.close();
    }
  }
});

async function openProductionClient(): Promise<ConnectedMcpClient> {
  const connected = await connectMcpClient({
    entryPoint: PROD_MCP_SERVER_ENTRY,
    cwd: tmpdir(),
  });
  openClients.push(connected);
  return connected;
}

async function openFixtureClient(mode = 'default'): Promise<ConnectedMcpClient> {
  const connected = await connectMcpClient({
    entryPoint: MOCK_MCP_SERVER_FIXTURE,
    args: [mode],
  });
  openClients.push(connected);
  return connected;
}

function getFirstText(result: { content?: unknown }): string {
  const content = Array.isArray(result.content) ? result.content : [];
  const first = content[0] as { type?: string; text?: string } | undefined;
  return typeof first?.text === 'string' ? first.text : '';
}

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitForProcessExit(pid: number, timeoutMs = 3_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isProcessRunning(pid)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return !isProcessRunning(pid);
}

describe('MCP Client Integration (production dist/mcp/server.js over stdio)', () => {
  it('completes initialization handshake, discovers all three tools, and inspects schemas', async () => {
    const connected = await openProductionClient();

    expect(connected.pid).toBeTypeOf('number');
    expect(connected.client.getServerVersion()).toMatchObject({
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
    });

    const { tools } = await connected.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'ask_documents',
      'get_document_chunks',
      'list_documents',
      'search_documents',
    ]);

    const byName = new Map(tools.map((tool) => [tool.name, tool]));

    for (const name of ['list_documents', 'search_documents', 'ask_documents', 'get_document_chunks']) {
      const tool = byName.get(name);
      expect(tool?.description?.trim().length).toBeGreaterThan(10);
      expect(tool?.inputSchema).toMatchObject({ type: 'object' });
      expect(tool?.outputSchema).toMatchObject({ type: 'object' });
    }

    expect(byName.get('search_documents')?.inputSchema.required).toContain('query');
    expect(byName.get('ask_documents')?.inputSchema.required).toContain('question');
    expect(byName.get('get_document_chunks')?.inputSchema.required).toContain('documentId');

    const stderr = connected.getStderr();
    expect(stderr).toContain(`[${MCP_SERVER_NAME}] MCP stdio server v${MCP_SERVER_VERSION} ready`);
    expect(stderr).not.toMatch(/GEMINI_API_KEY/i);
    expect(stderr).not.toMatch(/AIza[0-9A-Za-z_-]+/);
  });

  it('rejects invalid arguments and unknown tool names over real stdio JSON-RPC', async () => {
    const connected = await openProductionClient();

    const invalidResult = await connected.callTool('search_documents', {
      query: '   ',
      topK: 0,
    });
    expect(invalidResult.isError).toBe(true);

    await expect(connected.callTool('nonexistent_tool', {})).rejects.toThrow(
      /Tool nonexistent_tool not found/i,
    );
  });

  it('terminates the child server process cleanly on client close', async () => {
    const connected = await connectMcpClient({
      entryPoint: PROD_MCP_SERVER_ENTRY,
      cwd: tmpdir(),
    });
    const pid = connected.pid;
    expect(pid).toBeTypeOf('number');

    await connected.close();

    if (pid !== null) {
      const exited = await waitForProcessExit(pid);
      expect(exited).toBe(true);
    }
  });
});

describe('MCP Client Integration (deterministic mocked services over stdio)', () => {
  it('invokes list_documents over stdio and returns persisted summaries', async () => {
    const connected = await openFixtureClient();

    const listResult = await connected.callTool('list_documents', {});
    expect(listResult.isError).toBeFalsy();
    expect(listResult.structuredContent).toEqual({
      count: 1,
      documents: [
        {
          documentId: 'doc-1',
          filename: 'geminiClient.ts',
          chunkCount: 1,
        },
      ],
    });
  });

  it('invokes search_documents and returns structured matches and empty results', async () => {
    const connected = await openFixtureClient();

    const matchResult = await connected.callTool('search_documents', {
      query: 'gemini timeout',
      topK: 3,
    });
    expect(matchResult.isError).toBeFalsy();
    expect(matchResult.structuredContent).toEqual({
      query: 'gemini timeout',
      totalFound: 1,
      results: [
        {
          chunkId: 'doc-1:0',
          documentId: 'doc-1',
          filename: 'geminiClient.ts',
          chunkIndex: 0,
          startLine: 1,
          endLine: 45,
          content: 'export const DEFAULT_GEMINI_TIMEOUT_MS = 60_000;',
          distance: 0.12,
          similarity: 0.88,
        },
      ],
    });

    const emptyResult = await connected.callTool('search_documents', {
      query: 'no-matches',
    });
    expect(emptyResult.isError).toBeFalsy();
    expect(emptyResult.structuredContent).toEqual({
      query: 'no-matches',
      totalFound: 0,
      results: [],
    });
  });

  it('invokes get_document_chunks for existing and missing documents', async () => {
    const connected = await openFixtureClient();

    const foundResult = await connected.callTool('get_document_chunks', {
      documentId: 'doc-1',
    });
    expect(foundResult.isError).toBeFalsy();
    expect(foundResult.structuredContent).toEqual({
      documentId: 'doc-1',
      chunkCount: 1,
      chunks: [
        {
          chunkId: 'doc-1:0',
          documentId: 'doc-1',
          filename: 'geminiClient.ts',
          chunkIndex: 0,
          startLine: 1,
          endLine: 45,
          content: 'export const DEFAULT_GEMINI_TIMEOUT_MS = 60_000;',
        },
      ],
    });

    const missingResult = await connected.callTool('get_document_chunks', {
      documentId: 'missing-id',
    });
    expect(missingResult.isError).toBe(true);
    expect(getFirstText(missingResult)).toContain('[DOCUMENT_NOT_FOUND]');
  });

  it('invokes ask_documents for grounded answers and insufficient context', async () => {
    const connected = await openFixtureClient();

    const answerResult = await connected.callTool('ask_documents', {
      question: 'What is the default Gemini timeout?',
    });
    expect(answerResult.isError).toBeFalsy();
    expect(answerResult.structuredContent).toEqual({
      question: 'What is the default Gemini timeout?',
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
    });

    const noContextResult = await connected.callTool('ask_documents', {
      question: 'no-context',
    });
    expect(noContextResult.isError).toBeFalsy();
    expect(noContextResult.structuredContent).toEqual({
      question: 'no-context',
      answer: INSUFFICIENT_CONTEXT_ANSWER,
      hasSufficientContext: false,
      sources: [],
    });
  });

  it('propagates tool-level dependency errors and redacts secrets over stdio', async () => {
    const connected = await openFixtureClient();

    const vectorErr = await connected.callTool('search_documents', {
      query: 'trigger-vector-error',
    });
    expect(vectorErr.isError).toBe(true);
    expect(getFirstText(vectorErr)).toContain('[VECTOR_STORE_UNAVAILABLE]');

    const timeoutErr = await connected.callTool('ask_documents', {
      question: 'trigger-timeout',
    });
    expect(timeoutErr.isError).toBe(true);
    expect(getFirstText(timeoutErr)).toContain('[LLM_TIMEOUT]');

    const redactedErr = await connected.callTool('ask_documents', {
      question: 'trigger-secret-leak',
    });
    expect(redactedErr.isError).toBe(true);
    expect(getFirstText(redactedErr)).toContain('[LLM_ERROR]');
    expect(getFirstText(redactedErr)).toContain('key=[REDACTED]');
    expect(getFirstText(redactedErr)).not.toContain('test-secret-value');

    const repoErr = await connected.callTool('get_document_chunks', {
      documentId: 'trigger-repo-error',
    });
    expect(repoErr.isError).toBe(true);
    expect(getFirstText(repoErr)).toContain('[VECTOR_STORE_ERROR]');
  });
});
