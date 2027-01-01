import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HELPERS_DIR = dirname(fileURLToPath(import.meta.url));
export const PROD_MCP_SERVER_ENTRY = resolve(HELPERS_DIR, '../../dist/mcp/server.js');
export const MOCK_MCP_SERVER_FIXTURE = resolve(HELPERS_DIR, '../fixtures/mockMcpStdioServer.mjs');

export const DEFAULT_MCP_REQUEST_TIMEOUT_MS = 10_000;

export interface ConnectMcpClientOptions {
  /** Absolute path to the compiled MCP server entry point or fixture script. */
  entryPoint?: string;
  /** Extra CLI arguments passed after the entry point. */
  args?: string[];
  /** Working directory for the spawned server process. */
  cwd?: string;
  /** Additional environment variables merged over defined process.env values. */
  env?: Record<string, string>;
  /** Timeout applied to connect and close operations. */
  timeoutMs?: number;
  /** Client implementation metadata sent during initialization handshake. */
  clientInfo?: { name: string; version: string };
}

export interface ConnectedMcpClient {
  readonly client: Client;
  readonly transport: StdioClientTransport;
  readonly pid: number | null;
  getStderr: () => string;
  listTools: () => ReturnType<Client['listTools']>;
  callTool: (
    name: string,
    args?: Record<string, unknown>,
  ) => ReturnType<Client['callTool']>;
  close: () => Promise<void>;
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Timed out after ${timeoutMs}ms waiting for ${label}`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function buildChildEnv(extraEnv?: Record<string, string>): Record<string, string> {
  const baseEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === 'string') {
      baseEnv[key] = value;
    }
  }
  return {
    ...baseEnv,
    NODE_ENV: 'test',
    ...extraEnv,
  };
}

/**
 * Launches an MCP server subprocess and connects an official MCP SDK v2 Client
 * over StdioClientTransport. Cleans up the child process if connection fails.
 */
export async function connectMcpClient(
  options: ConnectMcpClientOptions = {},
): Promise<ConnectedMcpClient> {
  const entryPoint = options.entryPoint ?? PROD_MCP_SERVER_ENTRY;
  const timeoutMs = options.timeoutMs ?? DEFAULT_MCP_REQUEST_TIMEOUT_MS;

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entryPoint, ...(options.args ?? [])],
    cwd: options.cwd,
    stderr: 'pipe',
    env: buildChildEnv(options.env),
  });

  const stderrChunks: string[] = [];
  transport.stderr?.on('data', (chunk: Buffer) => {
    stderrChunks.push(chunk.toString('utf8'));
  });

  const client = new Client(
    options.clientInfo ?? { name: 'devdocs-mcp-integration-client', version: '0.1.0' },
  );

  try {
    await withTimeout(client.connect(transport), timeoutMs, `MCP connect (${entryPoint})`);
  } catch (error) {
    await Promise.allSettled([client.close(), transport.close()]);
    throw error;
  }

  let closed = false;

  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;
    await withTimeout(
      Promise.allSettled([client.close(), transport.close()]),
      timeoutMs,
      'MCP client/transport close',
    );
  };

  return {
    client,
    transport,
    get pid() {
      return transport.pid;
    },
    getStderr: () => stderrChunks.join(''),
    listTools: () => withTimeout(client.listTools(), timeoutMs, 'tools/list'),
    callTool: (name, args = {}) =>
      withTimeout(client.callTool({ name, arguments: args }), timeoutMs, `tools/call (${name})`),
    close,
  };
}
