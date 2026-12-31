import cors from 'cors';
import express, { type Express } from 'express';
import type { EnvConfig } from './config/env.js';
import { GeminiEmbeddingClient } from './embeddings/embeddingClient.js';
import { createDocumentRouter } from './routes/document.routes.js';
import { healthRouter } from './routes/health.routes.js';
import type { IngestionPipelineDependencies } from './services/documentIngestion.service.js';
import { createErrorHandler, notFoundHandler } from './utils/errorHandler.js';
import { ChromaConnectionManager } from './vectorstore/chromaClient.js';
import { ChromaDocumentRepository } from './vectorstore/documentRepository.js';

export type AppConfig = Pick<
  EnvConfig,
  | 'FRONTEND_URL'
  | 'NODE_ENV'
  | 'GEMINI_API_KEY'
  | 'GEMINI_EMBEDDING_MODEL'
  | 'EMBEDDING_DIMENSIONS'
  | 'CHROMA_HOST'
  | 'CHROMA_PORT'
>;

export function createApp(
  config: Pick<EnvConfig, 'FRONTEND_URL' | 'NODE_ENV'> & Partial<AppConfig>,
  injectedDeps?: Partial<IngestionPipelineDependencies>,
): Express {
  const app = express();

  app.use(
    cors({
      origin: config.FRONTEND_URL,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  const embeddingService =
    injectedDeps?.embeddingService ??
    new GeminiEmbeddingClient({
      apiKey: config.GEMINI_API_KEY,
      model: config.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001',
      dimensions: config.EMBEDDING_DIMENSIONS ?? 768,
    });

  const vectorRepository =
    injectedDeps?.vectorRepository ??
    new ChromaDocumentRepository(
      new ChromaConnectionManager({
        host: config.CHROMA_HOST ?? 'localhost',
        port: config.CHROMA_PORT ?? 8000,
      }),
    );

  app.use('/api/health', healthRouter);
  app.use(
    '/api/documents',
    createDocumentRouter({
      embeddingService,
      vectorRepository,
    }),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler(config.NODE_ENV));

  return app;
}
