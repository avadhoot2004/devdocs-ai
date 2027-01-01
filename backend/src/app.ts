import cors from 'cors';
import express, { type Express } from 'express';
import type { EnvConfig } from './config/env.js';
import { GeminiEmbeddingClient } from './embeddings/embeddingClient.js';
import { GeminiLlmClient } from './llm/geminiClient.js';
import type { LlmService } from './llm/types.js';
import { SemanticRetrievalService } from './retrieval/retrievalService.js';
import type { RetrievalService } from './retrieval/types.js';
import { createChatRouter } from './routes/chat.routes.js';
import { createDocumentRouter } from './routes/document.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { createSearchRouter } from './routes/search.routes.js';
import type { IngestionPipelineDependencies } from './services/documentIngestion.service.js';
import { DefaultRagService, type RagService } from './services/rag.service.js';
import { createErrorHandler, notFoundHandler } from './utils/errorHandler.js';
import { ChromaConnectionManager } from './vectorstore/chromaClient.js';
import { ChromaDocumentRepository } from './vectorstore/documentRepository.js';

export type AppConfig = Pick<
  EnvConfig,
  | 'FRONTEND_URL'
  | 'NODE_ENV'
  | 'GEMINI_API_KEY'
  | 'GEMINI_MODEL'
  | 'GEMINI_TIMEOUT_MS'
  | 'GEMINI_EMBEDDING_MODEL'
  | 'EMBEDDING_DIMENSIONS'
  | 'CHROMA_HOST'
  | 'CHROMA_PORT'
>;

export interface AppDependencies extends IngestionPipelineDependencies {
  retrievalService: Pick<RetrievalService, 'retrieve'>;
  llmService: Pick<LlmService, 'generateAnswer'>;
  ragService: Pick<RagService, 'answerQuestion'>;
}

export function createApp(
  config: Pick<EnvConfig, 'FRONTEND_URL' | 'NODE_ENV'> & Partial<AppConfig>,
  injectedDeps?: Partial<AppDependencies>,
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

  const retrievalService =
    injectedDeps?.retrievalService ??
    new SemanticRetrievalService({
      embeddingService,
      vectorRepository,
    });

  const llmService =
    injectedDeps?.llmService ??
    new GeminiLlmClient({
      apiKey: config.GEMINI_API_KEY,
      model: config.GEMINI_MODEL ?? 'gemini-3.8-flash',
      timeoutMs: config.GEMINI_TIMEOUT_MS,
    });

  const ragService =
    injectedDeps?.ragService ??
    new DefaultRagService({
      retrievalService,
      llmService,
    });

  app.use('/api/health', healthRouter);
  app.use(
    '/api/documents',
    createDocumentRouter({
      embeddingService,
      vectorRepository,
    }),
  );
  app.use('/api/search', createSearchRouter(retrievalService));
  app.use('/api/chat', createChatRouter(ragService));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config.NODE_ENV));

  return app;
}
