import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { serveStdio, type StdioServerHandle } from '@modelcontextprotocol/server/stdio';
import { parseEnv } from '../config/env.js';
import { createCoreServices } from '../services/createServices.js';
import { createMcpServer, MCP_SERVER_NAME, MCP_SERVER_VERSION } from './createMcpServer.js';

/**
 * Resolves backend/.env relative to this module so the MCP server loads
 * configuration regardless of the host's working directory, without overriding
 * environment variables already supplied by the spawning process.
 */
function loadBackendEnv(): void {
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const envPath = resolve(currentDir, '../../.env');
  dotenv.config({ path: envPath });
}

function logError(message: string, error?: unknown): void {
  const detail = error instanceof Error ? error.message : error !== undefined ? String(error) : '';
  const suffix = detail ? `: ${detail}` : '';
  console.error(`[${MCP_SERVER_NAME}] ${message}${suffix}`);
}

function registerShutdownHandlers(handle: StdioServerHandle): void {
  let isShuttingDown = false;

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    logError(`Received ${signal}, shutting down MCP stdio server`);
    try {
      await handle.close();
      process.exitCode = 0;
    } catch (error) {
      logError('Error while closing MCP stdio server', error);
      process.exitCode = 1;
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

function startMcpServer(): void {
  loadBackendEnv();

  const config = parseEnv(process.env);
  const services = createCoreServices(config);

  const handle = serveStdio(
    () =>
      createMcpServer({
        retrievalService: services.retrievalService,
        ragService: services.ragService,
        vectorRepository: services.vectorRepository,
      }),
    {
      onerror: (error) => {
        logError('Transport error', error);
      },
    },
  );

  registerShutdownHandlers(handle);
  logError(`MCP stdio server v${MCP_SERVER_VERSION} ready`);
}

try {
  startMcpServer();
} catch (error) {
  logError('Failed to start MCP stdio server', error);
  process.exit(1);
}
