import { McpServer } from '@modelcontextprotocol/server';
import type { CoreServices } from '../services/createServices.js';
import { registerAskDocumentsTool } from './tools/askDocuments.js';
import { registerGetDocumentChunksTool } from './tools/getDocumentChunks.js';
import { registerListDocumentsTool } from './tools/listDocuments.js';
import { registerSearchDocumentsTool } from './tools/searchDocuments.js';

export const MCP_SERVER_NAME = 'devdocs-ai';
export const MCP_SERVER_VERSION = '0.1.0';

export type McpServerDependencies = Pick<
  CoreServices,
  'retrievalService' | 'ragService' | 'vectorRepository'
>;

export interface CreateMcpServerOptions {
  name?: string;
  version?: string;
}

/**
 * Constructs a fresh McpServer instance wired to injected DevDocs services
 * and registers all DevDocs MCP tools.
 */
export function createMcpServer(
  deps: McpServerDependencies,
  options?: CreateMcpServerOptions,
): McpServer {
  const server = new McpServer(
    {
      name: options?.name ?? MCP_SERVER_NAME,
      version: options?.version ?? MCP_SERVER_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    },
  );

  registerListDocumentsTool(server, deps.vectorRepository);
  registerSearchDocumentsTool(server, deps.retrievalService);
  registerAskDocumentsTool(server, deps.ragService);
  registerGetDocumentChunksTool(server, deps.vectorRepository);

  return server;
}
